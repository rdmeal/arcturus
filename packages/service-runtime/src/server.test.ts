import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { describe, expect, onTestFinished, test } from "vite-plus/test";
import { z } from "zod";

import { captureLog } from "../test/capture-log.ts";
import { openJobDatabase } from "../test/job-database.ts";
import { addJob, createServiceApp, defineTask, sql, startServer } from "./index.ts";
import type { Database } from "./index.ts";

const fixtures = {
  // A server with a fake worker, for the shutdown tests.
  server: fileURLToPath(new URL("../test/fixtures/server.ts", import.meta.url)),
  // A service with a real worker and pool, for the job release tests.
  service: fileURLToPath(new URL("../test/fixtures/service.ts", import.meta.url)),
};

const ERROR = 50;

// The `service` fixture's limits: a grace period well inside the shutdown limit.
const serviceShutdownTimeoutMs = 3000;
const serviceJobGracePeriodMs = 300;

const address = z.object({ port: z.number() });

const logLine = z.object({ msg: z.string(), port: z.number().optional() });

/** The `server` fixture's arguments. */
const serverArgs = ({
  shutdownTimeoutMs,
  fails = "nothing",
  mode = "normal",
}: {
  shutdownTimeoutMs: number;
  fails?: "nothing" | "worker" | "onClose" | "telemetry";
  mode?: "normal" | "signal-before-listen";
}) => [String(shutdownTimeoutMs), fails, mode];

/** The `service` fixture's arguments. */
const serviceArgs = ({
  connectionString,
  mode = "normal",
}: {
  connectionString: string;
  mode?: "normal" | "signal-before-listen";
}) => [connectionString, String(serviceShutdownTimeoutMs), String(serviceJobGracePeriodMs), mode];

// The `service` fixture's task, defined again here to queue its job.
const waitTask = defineTask("testing.wait", z.object({ ms: z.number() }), () => Promise.resolve());

/** Queues a job for the `service` fixture's worker that waits a minute: long past any grace period. */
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
 * Spawns `fixture` with `args`, collecting the message of every line it logs, in order.
 * It resolves once the fixture has logged every message in `waitFor` (by default
 * `listening`), or, given `"exit"`, once it has exited.
 */
const startFixture = async ({
  fixture,
  args,
  waitFor = ["listening"],
}: {
  fixture: keyof typeof fixtures;
  args: string[];
  waitFor?: string[] | "exit";
}) => {
  const child = spawn(process.execPath, [fixtures[fixture], ...args], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  onTestFinished(() => {
    child.kill("SIGKILL");
  });

  const exit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.once("exit", (code, signal) => {
      resolve({ code, signal });
    });
  });
  // `exit` can come before the last of stdout has been read.
  const exited = (async () => {
    const [result] = await Promise.all([exit, once(child.stdout, "close")]);
    return result;
  })();

  const messages: string[] = [];
  const awaited = new Set(waitFor === "exit" ? [] : waitFor);
  const ready = Promise.withResolvers<true>();
  let port: number | undefined;
  let partial = "";
  child.stdout.on("data", (chunk) => {
    const lines = (partial + String(chunk)).split("\n");
    partial = lines.pop() ?? "";
    for (const line of lines) {
      const entry = logLine.safeParse(JSON.parse(line));
      if (entry.success) {
        messages.push(entry.data.msg);
        if (entry.data.msg === "listening") {
          port = entry.data.port;
        }
        awaited.delete(entry.data.msg);
        if (awaited.size === 0) {
          ready.resolve(true);
        }
      }
    }
  });
  child.once("exit", () => {
    if (awaited.size > 0) {
      ready.reject(new Error(`The fixture exited before it logged ${[...awaited].join(", ")}`));
    }
  });

  await (waitFor === "exit" ? exited : ready.promise);
  return {
    child,
    exited,
    messages,
    /** The fixture's address, once it has logged `listening`. */
    get url() {
      if (port === undefined) {
        throw new Error("The fixture hasn't logged that it is listening");
      }
      return `http://127.0.0.1:${port}`;
    },
  };
};

/** A port that another server is listening on until the test ends. */
const occupyPort = async (): Promise<number> => {
  const other = createServer();
  other.listen(0);
  await once(other, "listening");
  onTestFinished(() => {
    other.close();
  });
  return address.parse(other.address()).port;
};

describe("startServer", () => {
  test("answers /health/live and /health/ready on a running server", async () => {
    const { url } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 300 }),
    });

    const live = await fetch(`${url}/health/live`);
    const ready = await fetch(`${url}/health/ready`);

    expect(live.status).toBe(200);
    expect(await live.json()).toStrictEqual({ status: "live" });
    expect(ready.status).toBe(200);
    expect(await ready.json()).toStrictEqual({ status: "ready" });
  });

  test("completes a request in flight when SIGTERM arrives", async () => {
    const { child, url, exited } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000 }),
    });

    const slow = fetch(`${url}/slow?ms=200`);
    await sleep(50);
    child.kill("SIGTERM");

    const response = await slow;
    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "done" });
    const { code } = await exited;
    expect(code).toBe(0);
  });

  test("refuses new connections after SIGTERM", async () => {
    const { child, url, exited } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000 }),
    });

    const slow = fetch(`${url}/slow?ms=300`);
    await sleep(50);
    child.kill("SIGTERM");
    await sleep(100);

    await expect(fetch(`${url}/health/live`)).rejects.toThrow("fetch failed");
    await slow;
    const { code } = await exited;
    expect(code).toBe(0);
  });

  test("exits within the hard timeout when a request outlasts it", async () => {
    const { child, url, exited } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 300 }),
    });

    // Settled from the start, so its rejection when the process exits is never unhandled.
    const slow = Promise.allSettled([fetch(`${url}/slow?ms=5000`)]);
    await sleep(50);
    const signalledAt = Date.now();
    child.kill("SIGTERM");

    const { code } = await exited;
    expect(code).toBe(1);
    expect(Date.now() - signalledAt).toBeLessThan(2000);
    const [outcome] = await slow;
    expect(outcome.status).toBe("rejected");
  });

  test("exits cleanly on SIGINT", async () => {
    const { child, exited } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 300 }),
    });

    child.kill("SIGINT");

    const { code } = await exited;
    expect(code).toBe(0);
  });

  test("shuts down the same way when a signal arrives before the server is listening", async () => {
    const { exited, messages } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000, mode: "signal-before-listen" }),
      waitFor: "exit",
    });
    const { code } = await exited;

    expect(code).toBe(0);
    expect(messages).not.toContain("listening");
    expect(messages.indexOf("worker stopped")).toBeGreaterThan(-1);
    expect(messages.indexOf("onClose ran")).toBeGreaterThan(messages.indexOf("worker stopped"));
  });

  test("onClose runs after the server has closed", async () => {
    const { child, url, exited, messages } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000 }),
    });

    const slow = fetch(`${url}/slow?ms=200`);
    await sleep(50);
    child.kill("SIGTERM");
    await slow;

    const { code } = await exited;
    expect(code).toBe(0);
    expect(messages.filter((msg) => msg !== "request completed").slice(-3)).toStrictEqual([
      "slow request finished",
      "onClose ran",
      "telemetry flushed",
    ]);
  });

  test("stops the worker while a request is still in flight, and onClose runs after both", async () => {
    const { child, url, exited, messages } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000 }),
    });

    const slow = fetch(`${url}/slow?ms=200`);
    await sleep(50);
    child.kill("SIGTERM");
    await slow;

    const { code } = await exited;
    expect(code).toBe(0);
    expect(messages.filter((msg) => msg !== "request completed").slice(-4)).toStrictEqual([
      "worker stopped",
      "slow request finished",
      "onClose ran",
      "telemetry flushed",
    ]);
  });

  test("onClose still runs, and the exit code is 1, when the worker fails to stop", async () => {
    const { child, exited, messages } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000, fails: "worker" }),
    });

    child.kill("SIGTERM");

    const { code } = await exited;
    expect(code).toBe(1);
    expect(messages.slice(-3)).toStrictEqual([
      "the job worker failed to stop",
      "onClose ran",
      "telemetry flushed",
    ]);
  });

  test("logs an onClose that fails, and the exit code is 1", async () => {
    const { child, exited, messages } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000, fails: "onClose" }),
    });

    child.kill("SIGTERM");

    const { code } = await exited;
    expect(code).toBe(1);
    expect(messages.slice(-2)).toStrictEqual(["onClose failed", "telemetry flushed"]);
  });

  test("a flush that outlasts its time limit is logged, and the process exits without waiting for it", async () => {
    const { child, exited, messages } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 6000, fails: "telemetry" }),
    });

    const signalledAt = Date.now();
    child.kill("SIGTERM");

    const { code } = await exited;
    expect(code).toBe(0);
    expect(Date.now() - signalledAt).toBeLessThan(4000);
    expect(messages.slice(-2)).toStrictEqual(["onClose ran", "telemetry wasn't sent in time"]);
  });

  test("telemetry is flushed after onClose", async () => {
    const { child, exited, messages } = await startFixture({
      fixture: "server",
      args: serverArgs({ shutdownTimeoutMs: 1000 }),
    });

    child.kill("SIGTERM");

    const { code } = await exited;
    expect(code).toBe(0);
    expect(messages.slice(-2)).toStrictEqual(["onClose ran", "telemetry flushed"]);
  });

  test("stops the worker, runs onClose and rejects when the port is in use", async () => {
    const port = await occupyPort();
    const closed: string[] = [];

    const starting = startServer({
      app: createServiceApp(),
      port,
      worker: {
        isRunning: () => true,
        hasReleasedJobs: () => false,
        stop: () => {
          closed.push("worker");
          return Promise.resolve();
        },
      },
      onClose: () => {
        closed.push("onClose");
        return Promise.resolve();
      },
    });

    await expect(starting).rejects.toThrow("EADDRINUSE");
    expect(closed).toStrictEqual(["worker", "onClose"]);
  });

  test("without a worker, takes a shutdown limit shorter than the default job grace period", async () => {
    const port = await occupyPort();

    // A failed check would throw at once; the port in use makes it reject instead.
    const starting = startServer({ app: createServiceApp(), port, shutdownTimeoutMs: 1000 });

    await expect(starting).rejects.toThrow("EADDRINUSE");
  });

  test("still rejects with the port in use when onClose fails, which is logged", async () => {
    const port = await occupyPort();
    const records = captureLog();
    const { exitCode } = process;
    onTestFinished(() => {
      process.exitCode = exitCode;
    });

    const starting = startServer({
      app: createServiceApp(),
      port,
      onClose: () => Promise.reject(new Error("onClose went wrong")),
    });

    await expect(starting).rejects.toThrow("EADDRINUSE");
    expect(records()).toMatchObject([
      {
        level: ERROR,
        msg: "onClose failed",
        err: { message: "onClose went wrong" },
      },
    ]);
  });

  test("releases a job that outlasts the grace period, and closes the pool, before the shutdown limit", async () => {
    const { db, connectionString } = await openJobDatabase();
    await queueLongJob(db);
    const { child, exited, messages } = await startFixture({
      fixture: "service",
      args: serviceArgs({ connectionString }),
      waitFor: ["listening", "job started"],
    });

    const signalledAt = Date.now();
    child.kill("SIGTERM");
    const { code } = await exited;

    expect(code).toBe(0);
    expect(Date.now() - signalledAt).toBeLessThan(serviceShutdownTimeoutMs);
    expect(messages).toContain("onClose ran");
    expect(await jobRows(db)).toStrictEqual([{ attempts: 1, lockedAt: null }]);
  });

  test("telemetry is flushed before the exit that follows released jobs", async () => {
    const { db, connectionString } = await openJobDatabase();
    await queueLongJob(db);
    const { child, exited, messages } = await startFixture({
      fixture: "service",
      args: serviceArgs({ connectionString }),
      waitFor: ["listening", "job started"],
    });

    child.kill("SIGTERM");
    const { code } = await exited;

    expect(code).toBe(0);
    expect(await jobRows(db)).toStrictEqual([{ attempts: 1, lockedAt: null }]);
    expect(messages.slice(-2)).toStrictEqual(["onClose ran", "telemetry flushed"]);
  });

  test("a signal before the server is listening releases a running job the same way", async () => {
    const { db, connectionString } = await openJobDatabase();
    await queueLongJob(db);

    const { exited, messages } = await startFixture({
      fixture: "service",
      args: serviceArgs({ connectionString, mode: "signal-before-listen" }),
      waitFor: "exit",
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
