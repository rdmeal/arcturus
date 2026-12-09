import { Logger, runMigrations, runTaskList } from "graphile-worker";
import { Pool } from "pg";

import { log } from "../observability/log.ts";
import type { TaskList } from "./jobs.ts";
import { markReleased } from "./released-jobs.ts";

// graphile-worker logs every job it runs at info, so its info lines go to debug.
const workerLogLevels = { error: "error", warning: "warn", info: "debug", debug: "debug" } as const;

/**
 * A graphile-worker logger, writing to `log`. Of the data on a line it keeps
 * only the error, because the rest can hold a job, and so its payload. Once
 * `hasReleased()` is true, its errors and warnings go to debug: they come from
 * jobs being released and their code carrying on, and each release is already
 * logged as a warning.
 */
const createWorkerLogger = (hasReleased: () => boolean): Logger =>
  new Logger(() => (level, message, meta) => {
    // `createTaskList` has already logged a failed attempt, with the job's fields.
    const quiet = meta?.["failure"] === true || (hasReleased() && level !== "info");
    const pinoLevel = quiet ? "debug" : workerLogLevels[level];
    const err = meta?.["error"] ?? meta?.["fatalError"];
    log[pinoLevel]({ component: "graphile-worker", err }, message);
  });

/** graphile-worker's logger, writing to `log`, for code that runs jobs without `startWorker`. */
export const workerLogger = createWorkerLogger(() => false);

const defaultPoolSize = 10;

/**
 * A pool for graphile-worker, which `end()` closes. graphile-worker ends a pool
 * it opens itself without waiting, and stops listening for its errors first, so
 * a connection the database then drops would throw outside any handler.
 */
export const openWorkerPool = (
  connectionString: string,
  { max = defaultPoolSize }: { max?: number } = {},
): Pool => {
  const pool = new Pool({ connectionString, max });
  pool.on("error", (error) => {
    log.warn({ err: error }, "a job worker connection failed");
  });
  // The pool listens only to idle clients. One in use needs its own listener, or
  // its error would be thrown outside any handler. Its next query fails with it.
  pool.on("connect", (client) => {
    client.on("error", (error) => {
      log.debug({ err: error }, "a job worker connection in use failed");
    });
  });
  return pool;
};

/** How long jobs still running when the worker stops get to finish, before they are released. */
export const defaultJobGracePeriodMs = 5_000;

/** A running job worker. It stops running when stopped, or if it fails. */
export interface Worker {
  readonly isRunning: () => boolean;
  /**
   * Stops taking jobs, and resolves once its pool has closed. Jobs in progress
   * get `gracePeriodMs` to finish. Any still running then are released: handed
   * back to the queue to retry after their backoff, while their code carries on.
   */
  readonly stop: (options?: { gracePeriodMs?: number }) => Promise<void>;
  /** True once `stop()` has released a job, whose code may still be running. */
  readonly hasReleasedJobs: () => boolean;
}

const defaultConcurrency = 5;
// Connections graphile-worker needs beyond those its jobs use.
const spareConnections = 2;

export const startWorker = async (options: {
  connectionString: string;
  taskList: TaskList;
  /** How many jobs run at once. */
  concurrency?: number;
}): Promise<Worker> => {
  const { concurrency = defaultConcurrency } = options;
  const pool = openWorkerPool(options.connectionString, {
    max: Math.max(defaultPoolSize, concurrency + spareConnections),
  });
  let released = false;
  let releasedJobs = 0;
  const logger = createWorkerLogger(() => released);
  try {
    await runMigrations({ pgPool: pool, logger });
  } catch (error) {
    await pool.end();
    throw error;
  }
  // `runTaskList` rather than `run`, because only its worker pool can be shut
  // down forcefully once a graceful shutdown has begun. The pool is thenable,
  // resolving when it finishes, so it is never awaited or returned from a promise.
  const workerPool = runTaskList(
    {
      concurrency,
      logger,
      // The service's own shutdown stops the worker, before it ends the pool.
      noHandleSignals: true,
      // Without batching, graphile-worker records a finished job without
      // waiting, and its shutdown doesn't wait either, so ending the pool
      // straight after could lose the record and leave the job locked.
      // A batcher is flushed before shutdown completes.
      preset: { worker: { completeJobBatchDelay: 0, failJobBatchDelay: 0 } },
    },
    options.taskList,
    pool,
  );
  let running = true;
  let finished = false;
  let stopping: Promise<void> | undefined;
  const watching = (async () => {
    let err: unknown;
    try {
      await workerPool.promise;
    } catch (error) {
      err = error;
    }
    running = false;
    finished = true;
    // graphile-worker resolves its promise even when its worker has failed, after logging why.
    if (stopping === undefined) {
      log.error({ err }, "the job worker stopped unexpectedly");
    }
  })();
  const stopWithin = async (gracePeriodMs: number) => {
    // Settled from the start: once the forceful shutdown begins, the graceful one fails, as expected.
    const graceful = (async () => {
      try {
        await workerPool.gracefulShutdown();
        return { outcome: "stopped" } as const;
      } catch (error) {
        return { outcome: "failed", error } as const;
      }
    })();
    const graceEnded = Promise.withResolvers<{ outcome: "grace ended" }>();
    const timer = setTimeout(() => {
      graceEnded.resolve({ outcome: "grace ended" });
    }, gracePeriodMs);
    let first;
    try {
      first = await Promise.race([graceful, graceEnded.promise]);
    } finally {
      clearTimeout(timer);
    }
    if (first.outcome === "failed") {
      throw first.error;
    }
    if (first.outcome === "grace ended") {
      released = true;
      // Fails the jobs still running, which unlocks them with their attempt counted.
      const { forceFailedJobs } = await workerPool.forcefulShutdown(
        "still running when the service shut down",
      );
      releasedJobs += forceFailedJobs.length;
      for (const job of forceFailedJobs) {
        markReleased(job);
        const fields = { jobId: job.id, taskName: job.task_identifier, attempt: job.attempts };
        // graphile-worker counts an attempt when it takes the job, so one on its
        // last attempt is never taken again.
        if (job.attempts >= job.max_attempts) {
          log.error(
            fields,
            "a job on its last attempt was still running at shutdown, and won't run again",
          );
        } else {
          log.warn(fields, "a job still running at shutdown was released to retry");
        }
      }
    }
  };
  const stopAndClose = async (gracePeriodMs: number) => {
    try {
      // A worker pool that has already finished can't be shut down again.
      if (!finished) {
        await stopWithin(gracePeriodMs);
      }
    } finally {
      await watching;
      await pool.end();
    }
  };
  return Object.freeze({
    isRunning: () => running,
    hasReleasedJobs: () => releasedJobs > 0,
    stop: ({ gracePeriodMs = defaultJobGracePeriodMs } = {}) => {
      running = false;
      stopping ??= stopAndClose(gracePeriodMs);
      return stopping;
    },
  });
};
