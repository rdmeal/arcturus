import {
  addJob,
  ConflictError,
  createServiceApp,
  createTaskList,
  defineTask,
  sql,
} from "@arcturus/service-runtime";
import type { Database, TaskDefinition } from "@arcturus/service-runtime";
import { cloneDatabase } from "@arcturus/test-database";
import { describe, expect, onTestFinished, test as baseTest } from "vite-plus/test";
import { z } from "zod";

import { createServiceTest } from "./create-service-test.ts";
import { runQueuedJobs } from "./jobs.ts";

const WARN = 40;

interface Deps {
  db: Database;
  ran: string[];
}

const outcomePayload = z.object({
  outcome: z.enum(["succeed", "fail", "domain-error", "queue-another"]),
});

const outcomeTask: TaskDefinition<Deps, z.input<typeof outcomePayload>> = defineTask(
  "testing.outcome",
  outcomePayload,
  async (deps: Deps, { outcome }) => {
    deps.ran.push(outcome);
    if (outcome === "fail") {
      throw new Error("the job went wrong");
    }
    if (outcome === "domain-error") {
      throw new ConflictError("already-done", "This was already done.");
    }
    if (outcome === "queue-another") {
      await deps.db.transaction((connection) =>
        addJob(connection, outcomeTask, { outcome: "succeed" }),
      );
    }
  },
);

const queuedJob = z.object({ attempts: z.number() });

const createApp = (deps: Deps) =>
  createServiceApp({ db: deps.db })
    .post("/queue/:outcome", async (c) => {
      const payload = outcomePayload.parse({ outcome: c.req.param("outcome") });
      await deps.db.transaction((connection) => addJob(connection, outcomeTask, payload));
      return c.json({ queued: true });
    })
    .get("/ran", (c) => c.json({ ran: deps.ran }))
    .get("/queued", async (c) => {
      const jobs = await deps.db.read((connection) =>
        connection.any(sql.type(queuedJob)`select attempts from graphile_worker.jobs`),
      );
      return c.json({ jobs });
    });

const test = createServiceTest({
  parseConfig: () => ({}),
  testConfig: {},
  // Only services have migrated templates, and every template has graphile-worker's schema.
  database: "example",
  createDeps: ({ db }): Deps => ({ db, ran: [] }),
  createApp,
  createTaskList: (deps) => createTaskList([outcomeTask], deps),
});

describe("runJobs", () => {
  test("runs queued jobs until none can run", async ({ client, runJobs }) => {
    await client.queue[":outcome"].$post({ param: { outcome: "queue-another" } });

    await runJobs();

    const response = await client.ran.$get();
    expect(await response.json()).toStrictEqual({ ran: ["queue-another", "succeed"] });
  });

  test("fails the test when a job throws anything other than a domain error", async ({
    client,
    runJobs,
  }) => {
    await client.queue[":outcome"].$post({ param: { outcome: "fail" } });

    await expect(runJobs()).rejects.toThrow(/testing\.outcome.*the job went wrong/u);
  });

  test("with allowFailures, leaves the failed job to retry", async ({ client, runJobs }) => {
    await client.queue[":outcome"].$post({ param: { outcome: "fail" } });

    await runJobs({ allowFailures: true });

    const response = await client.queued.$get();
    expect(await response.json()).toStrictEqual({ jobs: [{ attempts: 1 }] });
  });

  test("with includeDelayed, runs a job that is waiting to retry", async ({ client, runJobs }) => {
    await client.queue[":outcome"].$post({ param: { outcome: "fail" } });
    await runJobs({ allowFailures: true });
    await runJobs({ allowFailures: true });
    const waiting = await client.queued.$get();
    expect(await waiting.json()).toStrictEqual({ jobs: [{ attempts: 1 }] });

    await runJobs({ allowFailures: true, includeDelayed: true });

    const retried = await client.queued.$get();
    expect(await retried.json()).toStrictEqual({ jobs: [{ attempts: 2 }] });
  });

  test("a domain error is logged as a warning with its code, doesn't fail the test and doesn't retry", async ({
    client,
    runJobs,
    captureLogs,
  }) => {
    await client.queue[":outcome"].$post({ param: { outcome: "domain-error" } });

    await runJobs();

    expect(captureLogs().filter((record) => record["level"] === WARN)).toMatchObject([
      { code: "already-done", taskName: "testing.outcome" },
    ]);

    const response = await client.queued.$get();
    expect(await response.json()).toStrictEqual({ jobs: [] });
  });
});

describe("runQueuedJobs", () => {
  baseTest("fails when the worker can't fetch jobs, even with allowFailures", async () => {
    // A database without graphile-worker's schema.
    const { connectionString } = await cloneDatabase({
      prefix: "jobs",
      onCleanup: onTestFinished,
    });

    const running = runQueuedJobs(
      connectionString,
      createTaskList([defineTask("testing.idle", z.object({}), () => Promise.resolve())], {}),
      { allowFailures: true },
    );

    await expect(running).rejects.toThrow(/The job worker failed.*\n.*graphile_worker/u);
  });
});
