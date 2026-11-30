import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { z } from "zod";

import { captureLog } from "../test/capture-log.ts";
import { openJobDatabase } from "../test/job-database.ts";
import { addJob, createTaskList, defineTask, sql, startWorker } from "./index.ts";

const ERROR = 50;

const countTask = (handler: (deps: unknown, payload: { count: number }) => Promise<void>) =>
  defineTask("testing.count", z.object({ count: z.number() }), handler);

describe("startWorker", () => {
  test("a started worker runs a queued job", async () => {
    const { db, connectionString } = await openJobDatabase();
    const { promise: ran, resolve: hasRun } = Promise.withResolvers<unknown>();
    const task = countTask((_deps, payload) => {
      hasRun(payload);
      return Promise.resolve();
    });
    const worker = await startWorker({ connectionString, taskList: createTaskList([task], {}) });
    onTestFinished(worker.stop);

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
    onTestFinished(worker.stop);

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

    const worker = await startWorker({ connectionString, taskList: {} });
    await worker.stop();

    expect(warn).not.toHaveBeenCalled();
  });

  test("a worker is running until it is stopped", async () => {
    const { connectionString } = await openJobDatabase();
    const worker = await startWorker({ connectionString, taskList: {} });
    onTestFinished(worker.stop);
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
    const worker = await startWorker({ connectionString, taskList: {} });
    onTestFinished(worker.stop);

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

  test("a worker that is stopped isn't logged as an error", async () => {
    const { connectionString } = await openJobDatabase();
    const records = captureLog();
    const worker = await startWorker({ connectionString, taskList: {} });

    await worker.stop();

    expect(records().filter((record) => record.level === ERROR)).toStrictEqual([]);
  });
});
