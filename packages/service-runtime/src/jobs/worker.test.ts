import { setTimeout as sleep } from "node:timers/promises";

import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { z } from "zod";

import { captureLog, silenceLog } from "../../test/capture-log.ts";
import { openJobDatabase } from "../../test/job-database.ts";
import { addJob, createTaskList, defineTask, sql, startWorker } from "../index.ts";
import type { Database } from "../index.ts";

const WARN = 40;
const ERROR = 50;

const isWarningOrWorse = (record: Record<string, unknown>) =>
  z.number().parse(record["level"]) >= WARN;

const countTask = (handler: (deps: unknown, payload: { count: number }) => Promise<void>) =>
  defineTask("testing.count", z.object({ count: z.number() }), handler);

const waitTask = (
  handler: (deps: unknown, payload: { ms: number; marker: string }) => Promise<void>,
) => defineTask("testing.wait", z.object({ ms: z.number(), marker: z.string() }), handler);

// Put in every wait job's payload, to show the payload is never logged.
const payloadMarker = "payload-marker-7f3a";

const jobRow = z.object({
  attempts: z.number(),
  lockedAt: z.unknown(),
  lockedBy: z.unknown(),
  secondsUntilRun: z.number(),
});

const jobRows = (db: Database) =>
  db.read((connection) =>
    connection.any(sql.type(jobRow)`
      select
        attempts,
        locked_at as "lockedAt",
        locked_by as "lockedBy",
        extract(epoch from run_at - now())::float8 as "secondsUntilRun"
      from graphile_worker.jobs
    `),
  );

/** The worker's connection for new jobs, the only one whose last query is its `LISTEN`. */
const listeningConnections = (db: Database) =>
  db.read((connection) =>
    connection.oneFirst(sql.type(z.object({ count: z.number() }))`
      select count(*)::int as count
      from pg_stat_activity
      where datname = current_database()
        and query like '%worker:migrate%'
        -- This query mentions it too.
        and pid <> pg_backend_pid()
    `),
  );

// graphile-worker fails every worker of a pool with no tasks.
const idleTaskList = () => createTaskList([countTask(() => Promise.resolve())], {});

/**
 * A worker running one wait job, resolving once the job has started. The job
 * waits `ms`, or, given `failWhen`, waits for it and then throws.
 */
const startWaitJob = async (
  db: Database,
  connectionString: string,
  { ms, failWhen, maxAttempts }: { ms: number; failWhen?: Promise<unknown>; maxAttempts?: number },
) => {
  const started = Promise.withResolvers<true>();
  const failing = Promise.withResolvers<true>();
  let runs = 0;
  const task = waitTask(async (_deps, payload) => {
    runs += 1;
    started.resolve(true);
    if (failWhen === undefined) {
      await sleep(payload.ms);
      return;
    }
    await failWhen;
    failing.resolve(true);
    throw new Error("the released job failed afterwards");
  });
  await db.transaction(async (connection) => {
    await addJob(connection, task, { ms, marker: payloadMarker });
    if (maxAttempts !== undefined) {
      await connection.query(sql.typeAlias("void")`
        update graphile_worker._private_jobs set max_attempts = ${maxAttempts}
      `);
    }
  });
  const worker = await startWorker({ connectionString, taskList: createTaskList([task], {}) });
  onTestFinished(() => worker.stop());
  await started.promise;
  return { worker, runs: () => runs, failing: failing.promise };
};

describe("startWorker", () => {
  test("a started worker runs a queued job", async () => {
    const { db, connectionString } = await openJobDatabase();
    const { promise: ran, resolve: hasRun } = Promise.withResolvers<unknown>();
    const task = countTask((_deps, payload) => {
      hasRun(payload);
      return Promise.resolve();
    });
    const worker = await startWorker({ connectionString, taskList: createTaskList([task], {}) });
    onTestFinished(() => worker.stop());

    await db.transaction((connection) => addJob(connection, task, { count: 2 }));

    expect(await ran).toStrictEqual({ count: 2 });
  });

  test("a started worker runs several jobs at once", async () => {
    const { db, connectionString } = await openJobDatabase();
    const first = Promise.withResolvers<boolean>();
    const second = Promise.withResolvers<boolean>();
    const started = new Map([
      [1, first],
      [2, second],
    ]);
    const bothStarted = Promise.all([first.promise, second.promise]);
    // Each job finishes only once the other has started.
    const task = countTask(async (_deps, { count }) => {
      started.get(count)?.resolve(true);
      await bothStarted;
    });
    const worker = await startWorker({ connectionString, taskList: createTaskList([task], {}) });
    onTestFinished(() => worker.stop());

    await db.transaction(async (connection) => {
      await addJob(connection, task, { count: 1 });
      await addJob(connection, task, { count: 2 });
    });

    expect(await bothStarted).toStrictEqual([true, true]);
  });

  test("the worker's pool has every error handler graphile-worker asks for", async () => {
    const { connectionString } = await openJobDatabase();
    const warn = vi.spyOn(console, "warn");
    onTestFinished(() => {
      warn.mockRestore();
    });

    const worker = await startWorker({ connectionString, taskList: idleTaskList() });
    await worker.stop();

    expect(warn).not.toHaveBeenCalled();
  });

  test("a worker is running until it is stopped", async () => {
    const { connectionString } = await openJobDatabase();
    const worker = await startWorker({ connectionString, taskList: idleTaskList() });
    onTestFinished(() => worker.stop());
    expect(worker.isRunning()).toBe(true);

    await worker.stop();

    expect(worker.isRunning()).toBe(false);
  });

  test("a worker that stops by itself is logged once as an error, and can still be stopped", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const { exitCode } = process;
    onTestFinished(() => {
      // graphile-worker sets it when it shuts itself down.
      process.exitCode = exitCode;
    });
    const worker = await startWorker({ connectionString, taskList: idleTaskList() });
    onTestFinished(() => worker.stop());

    // What another process's breaking migration of graphile-worker's schema
    // sends. Sent until it arrives, because the worker may not be listening yet.
    await vi.waitFor(async () => {
      await db.transaction((connection) =>
        connection.query(sql.typeAlias("void")`
          select from pg_notify('worker:migrate', '{"breaking": true, "migrationNumber": 999}')
        `),
      );
      expect(worker.isRunning()).toBe(false);
    });
    await worker.stop();

    expect(records().filter((record) => record.level === ERROR)).toMatchObject([
      { msg: "the job worker stopped unexpectedly" },
    ]);
  });

  test("a job that finishes within the grace period completes, and doesn't run again", async () => {
    const { db, connectionString } = await openJobDatabase();
    const { worker, runs } = await startWaitJob(db, connectionString, { ms: 100 });

    await worker.stop({ gracePeriodMs: 2000 });

    expect(await jobRows(db)).toStrictEqual([]);
    expect(runs()).toBe(1);
  });

  test("a job that outlasts the grace period is left queued and unlocked, with its attempt counted", async () => {
    const { db, connectionString } = await openJobDatabase();
    silenceLog();
    // The job's code carries on after it is released, until the test process exits.
    const { worker } = await startWaitJob(db, connectionString, { ms: 60_000 });

    await worker.stop({ gracePeriodMs: 200 });

    const [job, ...others] = await jobRows(db);
    expect(others).toStrictEqual([]);
    expect(job).toMatchObject({ attempts: 1, lockedAt: null, lockedBy: null });
    // graphile-worker's backoff after a first attempt is exp(1) seconds, about 2.7.
    expect(job?.secondsUntilRun).toBeGreaterThan(1.5);
    expect(job?.secondsUntilRun).toBeLessThan(3);
  });

  test("stopping with a job past its grace period resolves, and closes the pool", async () => {
    const { db, connectionString } = await openJobDatabase();
    silenceLog();
    const { worker } = await startWaitJob(db, connectionString, { ms: 60_000 });
    expect(await listeningConnections(db)).toBe(1);
    const stoppedAt = Date.now();

    await worker.stop({ gracePeriodMs: 200 });

    expect(Date.now() - stoppedAt).toBeLessThan(5000);
    expect(worker.isRunning()).toBe(false);
    // Postgres ends a backend shortly after its client has disconnected.
    await vi.waitFor(async () => {
      expect(await listeningConnections(db)).toBe(0);
    });
  });

  test("a released job is logged once, as a warning, with its job's fields and without its payload", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const { worker } = await startWaitJob(db, connectionString, { ms: 60_000 });

    await worker.stop({ gracePeriodMs: 200 });

    const released = records().filter((record) => record.level === WARN);
    expect(released).toMatchObject([
      {
        msg: "a job still running at shutdown was released to retry",
        taskName: "testing.wait",
        attempt: 1,
      },
    ]);
    expect(typeof released[0]?.["jobId"]).toBe("string");
    expect(JSON.stringify(records())).not.toContain(payloadMarker);
  });

  test("releasing a job logs nothing at error, even when the released job's code fails afterwards", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const released = Promise.withResolvers<true>();
    const { worker, failing } = await startWaitJob(db, connectionString, {
      ms: 60_000,
      failWhen: released.promise,
    });

    await worker.stop({ gracePeriodMs: 200 });
    released.resolve(true);
    await failing;
    // Time for graphile-worker to log the failure of a job it has released.
    await sleep(200);

    expect(records().filter((record) => isWarningOrWorse(record))).toMatchObject([
      { level: WARN, msg: "a job still running at shutdown was released to retry" },
    ]);
  });

  test("a job released on its last attempt is logged once as an error, not as released to retry", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const { worker } = await startWaitJob(db, connectionString, { ms: 60_000, maxAttempts: 1 });

    await worker.stop({ gracePeriodMs: 200 });

    expect(records().filter((record) => isWarningOrWorse(record))).toMatchObject([
      { level: ERROR, taskName: "testing.wait", attempt: 1 },
    ]);
    expect(await jobRows(db)).toMatchObject([{ attempts: 1, lockedAt: null }]);
  });

  test("a worker that is stopped isn't logged as an error", async () => {
    const { connectionString } = await openJobDatabase();
    const records = captureLog();
    const worker = await startWorker({ connectionString, taskList: idleTaskList() });

    await worker.stop();

    expect(records().filter((record) => record.level === ERROR)).toStrictEqual([]);
  });
});
