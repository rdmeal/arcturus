import { EventEmitter } from "node:events";

import { openWorkerPool, workerLogger } from "@arcturus/service-runtime";
import type { TaskList, Worker } from "@arcturus/service-runtime";
import { runTaskListOnce } from "graphile-worker";
import type { WorkerEvents } from "graphile-worker";

export interface RunJobsOptions {
  /** For a test about retries: a job that fails is left to retry instead of failing the test. */
  readonly allowFailures?: boolean;
  /** Also runs the jobs waiting for a later time, such as a retry's, as if it had come. */
  readonly includeDelayed?: boolean;
}

// graphile-worker's schedule follows the database's clock, which the test clock doesn't move.
const makeDelayedJobsDue = `
  select from graphile_worker.reschedule_jobs(
    array(select id from graphile_worker.jobs where run_at > now()),
    run_at => now()
  )
`;

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Runs the queued jobs, one at a time, until none can run now. A job that throws anything
 * other than a domain error fails the test, unless `allowFailures` is set. So
 * does a worker that can't run them, whatever is set
 * (docs/patterns/service-api-test.md rule 11).
 */
export const runQueuedJobs = async (
  connectionString: string,
  taskList: TaskList,
  { allowFailures = false, includeDelayed = false }: RunJobsOptions = {},
): Promise<void> => {
  const errors: unknown[] = [];
  const failures: string[] = [];
  // oxlint-disable-next-line unicorn/prefer-event-target -- graphile-worker's `events` option is a Node EventEmitter
  const events: WorkerEvents = new EventEmitter();
  events.on("job:error", ({ job, error }) => {
    errors.push(error);
    failures.push(
      `${job.task_identifier} (job ${job.id}, attempt ${job.attempts}): ${describeError(error)}`,
    );
  });
  // graphile-worker only logs its own failures when it runs once.
  const workerErrors: unknown[] = [];
  events.on("worker:getJob:error", ({ error }) => {
    workerErrors.push(error);
  });
  events.on("worker:fatalError", ({ error }) => {
    workerErrors.push(error);
  });
  const pool = openWorkerPool(connectionString);
  try {
    const client = await pool.connect();
    try {
      if (includeDelayed) {
        await client.query(makeDelayedJobsDue);
      }
      await runTaskListOnce(
        { events, logger: workerLogger, noHandleSignals: true },
        taskList,
        client,
      ).promise;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
  if (workerErrors.length > 0) {
    throw new AggregateError(
      workerErrors,
      `The job worker failed, so queued jobs may not have run:\n${workerErrors.map((error) => describeError(error)).join("\n")}`,
    );
  }
  if (failures.length > 0 && !allowFailures) {
    throw new AggregateError(
      errors,
      `A job failed, which fails the test unless it runs jobs with { allowFailures: true }:\n${failures.join("\n")}`,
    );
  }
};

/**
 * The worker an API test's app sees. Tests run jobs with `runJobs()` instead of
 * a live worker, so this one only reports whether it is running, until stopped.
 */
export const createTestWorker = (): Worker => {
  let running = true;
  return Object.freeze({
    isRunning: () => running,
    stop: () => {
      running = false;
      return Promise.resolve();
    },
    hasReleasedJobs: () => false,
  });
};
