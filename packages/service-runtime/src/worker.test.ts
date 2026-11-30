import { describe, expect, onTestFinished, test, vi } from "vite-plus/test";
import { z } from "zod";

import { openJobDatabase } from "../test/job-database.ts";
import { addJob, createTaskList, defineTask, startWorker } from "./index.ts";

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
});
