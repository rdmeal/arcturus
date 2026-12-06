import { Logger, run } from "graphile-worker";
import type { TaskList } from "graphile-worker";
import { Pool } from "pg";

import { log } from "./log.ts";

// graphile-worker logs every job it runs at info, so its info lines go to debug.
const workerLogLevels = { error: "error", warning: "warn", info: "debug", debug: "debug" } as const;

/**
 * graphile-worker's logger, writing to `log`. Of the data on a line it keeps only
 * the error, because the rest can hold a job, and so its payload.
 */
export const workerLogger = new Logger(() => (level, message, meta) => {
  // `createTaskList` has already logged a failed attempt, with the job's fields.
  const pinoLevel = meta?.["failure"] === true ? "debug" : workerLogLevels[level];
  const err = meta?.["error"] ?? meta?.["fatalError"];
  log[pinoLevel]({ component: "graphile-worker", err }, message);
});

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
  const runner = await run({
    pgPool: pool,
    taskList: options.taskList,
    concurrency,
    logger: workerLogger,
    // The service's own shutdown stops the worker, before it ends the pool.
    noHandleSignals: true,
  }).catch(async (error: unknown) => {
    await pool.end();
    throw error;
  });
  let running = true;
  let finished = false;
  let stopping: Promise<void> | undefined;
  const watching = (async () => {
    let err: unknown;
    try {
      await runner.promise;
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
    // graphile-worker's own stop waits for its jobs however long they take, and
    // logs a failure rather than rejecting.
    const stopped = runner.stop();
    const graceEnded = Promise.withResolvers<"grace ended">();
    const timer = setTimeout(() => {
      graceEnded.resolve("grace ended");
    }, gracePeriodMs);
    const outcome = await Promise.race([stopped, graceEnded.promise]);
    clearTimeout(timer);
    if (outcome === "grace ended") {
      // Fails the jobs still running, which unlocks them with their attempt counted.
      await runner.kill();
      await stopped;
    }
  };
  const stopAndClose = async (gracePeriodMs: number) => {
    try {
      // A runner that has already finished refuses to stop again.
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
    stop: ({ gracePeriodMs = defaultJobGracePeriodMs } = {}) => {
      running = false;
      stopping ??= stopAndClose(gracePeriodMs);
      return stopping;
    },
  });
};
