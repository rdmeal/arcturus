import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { describe, expect, onTestFinished, test } from "vite-plus/test";
import { z } from "zod";

import { openJobDatabase } from "../test/job-database.ts";
import { addJob, createServiceApp, defineTask, sql, startServer } from "./index.ts";
import type { Database } from "./index.ts";

const fixture = fileURLToPath(new URL("../test/fixtures/service.ts", import.meta.url));

const jobGracePeriodMs = 300;
const shutdownTimeoutMs = 3000;

const logLine = z.object({ msg: z.string() });

// The fixture's task, defined again here to queue its job.
const waitTask = defineTask("testing.wait", z.object({ ms: z.number() }), () => Promise.resolve());

/** Queues a job for the fixture's worker that waits a minute: long past any grace period. */
const queueLongJob = async (db: Database) => {
  await db.transaction((connection) => addJob(connection, waitTask, { ms: 60_000 }));
};

const jobRows = (db: Database) =>
  db.read((connection) =>
    connection.any(sql.type(z.object({ attempts: z.number(), lockedAt: z.unknown() }))`
      select attempts, locked_at as "lockedAt" from graphile_worker.jobs
    `),
  );

/**
 * Spawns the fixture service, with a real worker and pool, in `mode`. It
 * resolves once the fixture has logged every message in `waitFor`, or, given
 * none, once it has exited.
 */
const startFixture = async ({
  connectionString,
  mode,
  waitFor = [],
}: {
  connectionString: string;
  mode: "normal" | "signal-before-listen";
  waitFor?: string[];
}) => {
  const child = spawn(
    process.execPath,
    [fixture, connectionString, String(shutdownTimeoutMs), String(jobGracePeriodMs), mode],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  onTestFinished(() => {
    child.kill("SIGKILL");
  });

  // `exit` can come before the last of stdout has been read.
  const exitCode = new Promise<number | null>((resolve) => {
    child.once("exit", (code) => {
      resolve(code);
    });
  });
  const exited = (async () => {
    const [code] = await Promise.all([exitCode, once(child.stdout, "close")]);
    return { code };
  })();

  const messages: string[] = [];
  const awaited = new Set(waitFor);
  const ready = Promise.withResolvers<true>();
  let partial = "";
  child.stdout.on("data", (chunk) => {
    const lines = (partial + String(chunk)).split("\n");
    partial = lines.pop() ?? "";
    for (const line of lines) {
      const entry = logLine.safeParse(JSON.parse(line));
      if (entry.success) {
        messages.push(entry.data.msg);
        awaited.delete(entry.data.msg);
        if (awaited.size === 0) {
          ready.resolve(true);
        }
      }
    }
  });
  child.once("exit", () => {
    if (waitFor.length > 0) {
      ready.reject(new Error(`The fixture exited before it logged ${[...awaited].join(", ")}`));
    }
  });

  await (waitFor.length > 0 ? ready.promise : exited);
  return { child, exited, messages };
};

describe("startServer with a worker", () => {
  test("releases a job that outlasts the grace period, and closes the pool, before the shutdown limit", async () => {
    const { db, connectionString } = await openJobDatabase();
    await queueLongJob(db);
    const { child, exited, messages } = await startFixture({
      connectionString,
      mode: "normal",
      waitFor: ["listening", "job started"],
    });

    const signalledAt = Date.now();
    child.kill("SIGTERM");
    const { code } = await exited;

    expect(code).toBe(0);
    expect(Date.now() - signalledAt).toBeLessThan(shutdownTimeoutMs);
    expect(messages).toContain("onClose ran");
    expect(await jobRows(db)).toStrictEqual([{ attempts: 1, lockedAt: null }]);
  });

  test("a signal before the server is listening releases a running job the same way", async () => {
    const { db, connectionString } = await openJobDatabase();
    await queueLongJob(db);

    const { exited, messages } = await startFixture({
      connectionString,
      mode: "signal-before-listen",
    });
    const { code } = await exited;

    expect(code).toBe(0);
    expect(messages).not.toContain("listening");
    expect(messages).toContain("onClose ran");
    expect(await jobRows(db)).toStrictEqual([{ attempts: 1, lockedAt: null }]);
  });

  test("throws when the job grace period isn't shorter than the shutdown limit", () => {
    expect(() =>
      startServer({
        app: createServiceApp(),
        port: 0,
        shutdownTimeoutMs: 1000,
        jobGracePeriodMs: 1000,
        worker: {
          isRunning: () => true,
          stop: () => Promise.resolve(),
          hasReleasedJobs: () => false,
        },
      }),
    ).toThrow("jobGracePeriodMs");
  });
});
