import { SpanKind, trace } from "@opentelemetry/api";
import { describe, expect, test, vi } from "vite-plus/test";
import { z } from "zod";

import { silenceLog } from "../../test/capture-log.ts";
import { openJobDatabase, runQueuedJobs } from "../../test/job-database.ts";
import { serveApp } from "../../test/serve-app.ts";
import { parentOf, recordSpans, spanNamed } from "../../test/span-recorder.ts";
import { addJob, annotate, createServiceApp, createTaskList, defineTask, sql } from "../index.ts";
import type { Database } from "../index.ts";

/** Makes every job that is waiting out a retry's backoff runnable now. */
const endBackoff = (db: Database) =>
  db.transaction((connection) =>
    connection.query(sql.typeAlias("void")`
      select from graphile_worker.reschedule_jobs(
        array(select id from graphile_worker.jobs), run_at => now()
      )
    `),
  );

const callPayload = z.object({ count: z.number() });

describe("job spans", () => {
  test("a request, the job it queues and the request the job makes are one trace", async () => {
    const spans = recordSpans();
    silenceLog();
    const { db, connectionString } = await openJobDatabase();
    const target = { baseUrl: "" };
    const callTask = defineTask("testing.call", callPayload, async () => {
      await fetch(`${target.baseUrl}/called`);
    });
    const app = createServiceApp()
      .post("/queue", async (c) => {
        await db.transaction((connection) => addJob(connection, callTask, { count: 1 }));
        return c.text("queued");
      })
      .get("/called", (c) => c.text("called"));
    target.baseUrl = await serveApp(app);

    await fetch(`${target.baseUrl}/queue`, { method: "POST" });
    const errors = await runQueuedJobs(connectionString, createTaskList([callTask], {}));

    expect(errors).toStrictEqual([]);
    const job = spanNamed(spans(), "process testing.call");
    const call = parentOf(spans(), spanNamed(spans(), "GET /called"));
    expect(job.kind).toBe(SpanKind.CONSUMER);
    expect(parentOf(spans(), job)).toBe(spanNamed(spans(), "POST /queue"));
    expect(call.kind).toBe(SpanKind.CLIENT);
    expect(parentOf(spans(), call)).toBe(job);
  });

  test("a job's retries are sibling spans", async () => {
    const spans = recordSpans();
    silenceLog();
    const { db, connectionString } = await openJobDatabase();
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("the first attempt fails"))
      .mockResolvedValue();
    const flakyTask = defineTask("testing.flaky", callPayload, handler);
    const taskList = createTaskList([flakyTask], {});
    await trace.getTracer("test").startActiveSpan("queue", async (span) => {
      await db.transaction((connection) => addJob(connection, flakyTask, { count: 1 }));
      span.end();
    });

    await runQueuedJobs(connectionString, taskList);
    await endBackoff(db);
    await runQueuedJobs(connectionString, taskList);

    const queue = spanNamed(spans(), "queue");
    const runs = spans().filter((span) => span.name === "process testing.flaky");
    expect(runs.map((run) => run.attributes["arcturus.attempt"])).toStrictEqual([1, 2]);
    expect(runs.map((run) => parentOf(spans(), run))).toStrictEqual([queue, queue]);
  });

  test("annotated fields reach the job's span", async () => {
    const spans = recordSpans();
    const { db, connectionString } = await openJobDatabase();
    const annotatingTask = defineTask("testing.annotating", callPayload, () => {
      annotate({ matchId: "match-1" });
      return Promise.resolve();
    });
    await db.transaction((connection) => addJob(connection, annotatingTask, { count: 1 }));

    await runQueuedJobs(connectionString, createTaskList([annotatingTask], {}));

    const { attributes } = spanNamed(spans(), "process testing.annotating");
    expect(attributes).toMatchObject({
      "arcturus.match_id": "match-1",
      "arcturus.task_name": "testing.annotating",
      "arcturus.attempt": 1,
    });
    expect(attributes["arcturus.job_id"]).toMatch(/^\d+$/u);
  });

  test("a job queued outside any span starts its own trace", async () => {
    const spans = recordSpans();
    const { db, connectionString } = await openJobDatabase();
    const quietTask = defineTask("testing.quiet", callPayload, () => Promise.resolve());
    await db.transaction((connection) => addJob(connection, quietTask, { count: 1 }));

    await runQueuedJobs(connectionString, createTaskList([quietTask], {}));

    expect(spanNamed(spans(), "process testing.quiet").parentSpanContext).toBeUndefined();
  });
});

describe("newTrace jobs", () => {
  test("a newTrace job starts a new trace linked to its cause", async () => {
    const spans = recordSpans();
    const { db, connectionString } = await openJobDatabase();
    const startTask = defineTask("testing.start", callPayload, () => Promise.resolve());
    await trace.getTracer("test").startActiveSpan("cause", async (span) => {
      await db.transaction((connection) =>
        addJob(connection, startTask, { count: 1 }, { newTrace: true }),
      );
      span.end();
    });

    await runQueuedJobs(connectionString, createTaskList([startTask], {}));

    const cause = spanNamed(spans(), "cause");
    const created = spanNamed(spans(), "create testing.start");
    expect(created.kind).toBe(SpanKind.PRODUCER);
    expect(created.parentSpanContext).toBeUndefined();
    expect(created.spanContext().traceId).not.toBe(cause.spanContext().traceId);
    expect(created.links.map((link) => link.context.spanId)).toStrictEqual([
      cause.spanContext().spanId,
    ]);
    expect(parentOf(spans(), spanNamed(spans(), "process testing.start"))).toBe(created);
  });

  test("a newTrace job's retries are siblings in its new trace", async () => {
    const spans = recordSpans();
    silenceLog();
    const { db, connectionString } = await openJobDatabase();
    const handler = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("the first attempt fails"))
      .mockResolvedValue();
    const startTask = defineTask("testing.start", callPayload, handler);
    const taskList = createTaskList([startTask], {});
    await db.transaction((connection) =>
      addJob(connection, startTask, { count: 1 }, { newTrace: true }),
    );

    await runQueuedJobs(connectionString, taskList);
    await endBackoff(db);
    await runQueuedJobs(connectionString, taskList);

    const created = spanNamed(spans(), "create testing.start");
    const runs = spans().filter((span) => span.name === "process testing.start");
    expect(runs.map((run) => parentOf(spans(), run))).toStrictEqual([created, created]);
  });
});
