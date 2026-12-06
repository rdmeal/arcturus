import { EventEmitter } from "node:events";

import { runTaskListOnce } from "graphile-worker";
import type { TaskList, WorkerEvents } from "graphile-worker";
import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { captureLog, silenceLog } from "../test/capture-log.ts";
import { openJobDatabase } from "../test/job-database.ts";
import {
  addJob,
  annotate,
  ConflictError,
  createTaskList,
  defineTask,
  log,
  openWorkerPool,
  sql,
  startWorker,
  workerLogger,
} from "./index.ts";
import type { Database } from "./index.ts";

const DEBUG = 20;
const WARN = 40;
const ERROR = 50;

/** Runs every job that can run now, and returns the errors the jobs threw. */
const runQueuedJobs = async (connectionString: string, taskList: TaskList): Promise<unknown[]> => {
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

const queuedJobs = (db: Database) =>
  db.read((connection) =>
    connection.any(sql.type(z.object({ taskIdentifier: z.string(), attempts: z.number() }))`
      select task_identifier as "taskIdentifier", attempts
      from graphile_worker.jobs
    `),
  );

const countPayload = z.object({ count: z.number().int().positive() });

const countTask = (handler: (deps: unknown, payload: { count: number }) => Promise<void>) =>
  defineTask("testing.count", countPayload, handler);

describe("addJob", () => {
  test("a job queued in a transaction that commits is queued", async () => {
    const { db, connectionString } = await openJobDatabase();
    const received: unknown[] = [];
    const task = countTask((_deps, payload) => {
      received.push(payload);
      return Promise.resolve();
    });

    await db.transaction((connection) => addJob(connection, task, { count: 3 }));
    const errors = await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(errors).toStrictEqual([]);
    expect(received).toStrictEqual([{ count: 3 }]);
  });

  test("a job queued in a transaction that throws is rolled back with the transaction's rows", async () => {
    const { db } = await openJobDatabase();
    const task = countTask(() => Promise.resolve());
    await db.transaction((connection) =>
      connection.query(sql.typeAlias("void")`create table things (id int primary key)`),
    );

    const queuing = db.transaction(async (connection) => {
      await connection.query(sql.typeAlias("void")`insert into things (id) values (1)`);
      await addJob(connection, task, { count: 1 });
      throw new Error("the command failed after queuing");
    });

    await expect(queuing).rejects.toThrow("the command failed after queuing");
    expect(await queuedJobs(db)).toStrictEqual([]);
    const things = await db.read((connection) =>
      connection.any(sql.type(z.object({ id: z.number() }))`select id from things`),
    );
    expect(things).toStrictEqual([]);
  });

  test("rejects a payload that doesn't match the task's schema when queued", async () => {
    const { db } = await openJobDatabase();
    const task = countTask(() => Promise.resolve());

    const queuing = db.transaction((connection) => addJob(connection, task, { count: -1 }));

    await expect(queuing).rejects.toThrow(z.ZodError);
    expect(await queuedJobs(db)).toStrictEqual([]);
  });
});

describe("the reserved _trace key", () => {
  test("a payload schema that defines _trace is refused", () => {
    const tracedPayload = z.object({ count: z.number(), _trace: z.string() });

    expect(() =>
      // @ts-expect-error -- `_trace` is reserved for trace context
      defineTask("testing.traced", tracedPayload, () => Promise.resolve()),
    ).toThrow('A payload schema can\'t define "_trace"');
  });

  test("a handler never sees _trace, even with a strict schema", async () => {
    const { db, connectionString } = await openJobDatabase();
    const received: unknown[] = [];
    const task = defineTask(
      "testing.count",
      z.strictObject({ count: z.number() }),
      (_deps, payload) => {
        received.push(payload);
        return Promise.resolve();
      },
    );
    // Queued with trace context, as addJob writes it, so the test doesn't depend on a recorded span.
    await db.transaction((connection) =>
      connection.query(sql.typeAlias("void")`
        select from graphile_worker.add_job(
          'testing.count', '{"count": 1, "_trace": {"traceparent": "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01"}}'::json
        )
      `),
    );

    const errors = await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(errors).toStrictEqual([]);
    expect(received).toStrictEqual([{ count: 1 }]);
  });
});

describe("createTaskList", () => {
  test("throws when two tasks have the same name", () => {
    const tasks = [countTask(() => Promise.resolve()), countTask(() => Promise.resolve())] as const;

    expect(() => createTaskList(tasks, {})).toThrow('Two tasks are named "testing.count"');
  });

  test("fails a job whose stored payload doesn't match the task's schema", async () => {
    const { db, connectionString } = await openJobDatabase();
    silenceLog();
    const received: unknown[] = [];
    const task = countTask((_deps, payload) => {
      received.push(payload);
      return Promise.resolve();
    });
    // Queued past addJob's check, as a job queued by older code could be.
    await db.transaction((connection) =>
      connection.query(sql.typeAlias("void")`
        select from graphile_worker.add_job('testing.count', '{"count": "three"}'::json)
      `),
    );

    const errors = await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(z.ZodError);
    expect(received).toStrictEqual([]);
  });

  test("logs a domain error as a warning with its code and completes the job", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const task = countTask(() =>
      Promise.reject(new ConflictError("already-counted", "This count has already been made.")),
    );
    await db.transaction((connection) => addJob(connection, task, { count: 1 }));

    const errors = await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(errors).toStrictEqual([]);
    expect(await queuedJobs(db)).toStrictEqual([]);
    expect(records()).toContainEqual(
      expect.objectContaining({ level: WARN, code: "already-counted", taskName: "testing.count" }),
    );
  });

  test("a job released by another worker doesn't change how a job with the same ID is logged", async () => {
    const records = captureLog();
    const released = await openJobDatabase();
    const started = Promise.withResolvers<true>();
    const neverEnds = Promise.withResolvers<undefined>().promise;
    const longTask = countTask(async () => {
      started.resolve(true);
      await neverEnds;
    });
    await released.db.transaction((connection) => addJob(connection, longTask, { count: 1 }));
    const worker = await startWorker({
      connectionString: released.connectionString,
      taskList: createTaskList([longTask], {}),
    });
    await started.promise;
    await worker.stop({ gracePeriodMs: 100 });
    // A fresh database numbers its jobs from 1 again.
    const { db, connectionString } = await openJobDatabase();
    const task = countTask(() =>
      Promise.reject(new ConflictError("already-counted", "This count has already been made.")),
    );
    await db.transaction((connection) => addJob(connection, task, { count: 1 }));

    await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(await queuedJobs(db)).toStrictEqual([]);
    expect(records()).toContainEqual(
      expect.objectContaining({ level: WARN, code: "already-counted", jobId: "1" }),
    );
  });

  test("rethrows any other error so the job is retried", async () => {
    const { db, connectionString } = await openJobDatabase();
    silenceLog();
    const failure = new Error("the count went wrong");
    const task = countTask(() => Promise.reject(failure));
    await db.transaction((connection) => addJob(connection, task, { count: 1 }));

    const errors = await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(errors).toStrictEqual([failure]);
    expect(await queuedJobs(db)).toStrictEqual([{ taskIdentifier: "testing.count", attempts: 1 }]);
  });

  test("logs an attempt that will be retried once, as a warning with the error and the job's fields", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const task = countTask(() => {
      annotate({ matchId: "match-1" });
      return Promise.reject(new Error("the count went wrong"));
    });
    await db.transaction((connection) => addJob(connection, task, { count: 1 }));

    await runQueuedJobs(connectionString, createTaskList([task], {}));

    const aboveDebug = records().filter((record) => Number(record.level) > DEBUG);
    expect(aboveDebug).toMatchObject([
      {
        level: WARN,
        msg: "job attempt failed",
        err: { message: "the count went wrong" },
        taskName: "testing.count",
        attempt: 1,
        matchId: "match-1",
      },
    ]);
    expect(aboveDebug[0]?.jobId).toMatch(/^\d+$/u);
  });

  test("logs a job's last failed attempt once, as an error", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const task = countTask(() => Promise.reject(new Error("the count went wrong")));
    // Queued past addJob, which doesn't set the number of attempts.
    await db.transaction((connection) =>
      connection.query(sql.typeAlias("void")`
        select from graphile_worker.add_job(
          'testing.count', '{"count": 1}'::json, max_attempts => 1
        )
      `),
    );

    await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(records().filter((record) => Number(record.level) > DEBUG)).toMatchObject([
      {
        level: ERROR,
        msg: "job failed on its last attempt",
        err: { message: "the count went wrong" },
        taskName: "testing.count",
        attempt: 1,
      },
    ]);
  });

  test.for([
    { outcome: "succeeds", handler: () => Promise.resolve() },
    { outcome: "fails", handler: () => Promise.reject(new Error("the count went wrong")) },
  ])("never logs the payload of a job that $outcome", async ({ handler }) => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const task = countTask(handler);
    await db.transaction((connection) => addJob(connection, task, { count: 987_654_321 }));

    await runQueuedJobs(connectionString, createTaskList([task], {}));

    expect(records().some((record) => record.component === "graphile-worker")).toBe(true);
    expect(JSON.stringify(records())).not.toContain("987654321");
  });

  test("log lines written by a job carry its job ID, task name and attempt", async () => {
    const { db, connectionString } = await openJobDatabase();
    const records = captureLog();
    const task = countTask(() => {
      log.info("counting");
      return Promise.resolve();
    });
    await db.transaction((connection) => addJob(connection, task, { count: 1 }));

    await runQueuedJobs(connectionString, createTaskList([task], {}));

    const counting = records().find((record) => record.msg === "counting");
    expect(counting).toMatchObject({ taskName: "testing.count", attempt: 1 });
    expect(counting?.jobId).toMatch(/^\d+$/u);
  });
});
