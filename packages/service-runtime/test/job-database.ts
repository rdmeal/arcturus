import { EventEmitter } from "node:events";

import { cloneDatabase } from "@arcturus/test-database";
import { Logger, runMigrations, runTaskListOnce } from "graphile-worker";
import type { TaskList, WorkerEvents } from "graphile-worker";
import { onTestFinished } from "vite-plus/test";

import { createDatabase, openWorkerPool, workerLogger } from "../src/index.ts";
import type { Database } from "../src/index.ts";

const quietLogger = new Logger(() => () => {
  // graphile-worker's own lines would only clutter the test output.
});

/** An empty database of the test's own, with graphile-worker's schema. */
export const openJobDatabase = async (): Promise<{ db: Database; connectionString: string }> => {
  const { connectionString } = await cloneDatabase({ prefix: "jobs", onCleanup: onTestFinished });
  const pool = openWorkerPool(connectionString);
  await runMigrations({ pgPool: pool, logger: quietLogger });
  await pool.end();
  const { db, close } = await createDatabase({ connectionString });
  onTestFinished(close);
  return { db, connectionString };
};

/** Runs every job that can run now, and returns the errors the jobs threw. */
export const runQueuedJobs = async (
  connectionString: string,
  taskList: TaskList,
): Promise<unknown[]> => {
  const errors: unknown[] = [];
  // oxlint-disable-next-line unicorn/prefer-event-target -- graphile-worker's `events` option is a Node EventEmitter
  const events: WorkerEvents = new EventEmitter();
  events.on("job:error", ({ error }) => {
    errors.push(error);
  });
  const pool = openWorkerPool(connectionString);
  const client = await pool.connect();
  await runTaskListOnce({ events, logger: workerLogger, noHandleSignals: true }, taskList, client)
    .promise;
  client.release();
  await pool.end();
  return errors;
};
