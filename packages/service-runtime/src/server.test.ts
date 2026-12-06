import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { describe, expect, onTestFinished, test } from "vite-plus/test";
import { z } from "zod";

import { captureLog } from "../test/capture-log.ts";
import { createServiceApp, startServer } from "./index.ts";

const fixture = fileURLToPath(new URL("../test/fixtures/server.ts", import.meta.url));

const ERROR = 50;

const address = z.object({ port: z.number() });

const logLine = z.object({ msg: z.string(), port: z.number().optional() });

/** Spawns the fixture server, collecting the message of every line it logs, in order. */
const spawnFixture = (
  args: string[],
  onLine: (entry: z.infer<typeof logLine>) => void = () => {},
) => {
  const child = spawn(process.execPath, [fixture, ...args], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  onTestFinished(() => {
    child.kill("SIGKILL");
  });

  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.once("exit", (code, signal) => {
      resolve({ code, signal });
    });
  });

  const messages: string[] = [];
  let partial = "";
  child.stdout.on("data", (chunk) => {
    const lines = (partial + String(chunk)).split("\n");
    partial = lines.pop() ?? "";
    for (const line of lines) {
      const entry = logLine.safeParse(JSON.parse(line));
      if (entry.success) {
        messages.push(entry.data.msg);
        onLine(entry.data);
      }
    }
  });

  return { child, exited, messages };
};

/** Spawns the fixture server and resolves once it logs `listening`. */
const startFixture = async ({
  shutdownTimeoutMs,
  fails = "nothing",
}: {
  shutdownTimeoutMs: number;
  fails?: "nothing" | "worker" | "onClose";
}) => {
  const listening = Promise.withResolvers<number>();
  const { child, exited, messages } = spawnFixture([String(shutdownTimeoutMs), fails], (entry) => {
    if (entry.msg === "listening" && entry.port !== undefined) {
      listening.resolve(entry.port);
    }
  });
  child.once("exit", () => {
    listening.reject(new Error("The fixture exited before it was listening"));
  });
  const port = await listening.promise;

  return { child, port, url: `http://127.0.0.1:${port}`, exited, messages };
};

/** Spawns the fixture server, for one that may never be listening, and resolves once it exits. */
const runFixtureToExit = async (args: string[]) => {
  const { child, exited, messages } = spawnFixture(args);
  // `exit` can come before the last of stdout has been read.
  const [{ code, signal }] = await Promise.all([exited, once(child.stdout, "close")]);
  return { code, signal, messages };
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
    const { url } = await startFixture({ shutdownTimeoutMs: 300 });

    const live = await fetch(`${url}/health/live`);
    const ready = await fetch(`${url}/health/ready`);

    expect(live.status).toBe(200);
    expect(await live.json()).toStrictEqual({ status: "live" });
    expect(ready.status).toBe(200);
    expect(await ready.json()).toStrictEqual({ status: "ready" });
  });

  test("completes a request in flight when SIGTERM arrives", async () => {
    const { child, url, exited } = await startFixture({ shutdownTimeoutMs: 1000 });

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
    const { child, url, exited } = await startFixture({ shutdownTimeoutMs: 1000 });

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
    const { child, url, exited } = await startFixture({ shutdownTimeoutMs: 300 });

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
    const { child, exited } = await startFixture({ shutdownTimeoutMs: 300 });

    child.kill("SIGINT");

    const { code } = await exited;
    expect(code).toBe(0);
  });

  test("shuts down the same way when a signal arrives before the server is listening", async () => {
    const { code, messages } = await runFixtureToExit(["1000", "nothing", "signal-before-listen"]);

    expect(code).toBe(0);
    expect(messages).not.toContain("listening");
    expect(messages.indexOf("worker stopped")).toBeGreaterThan(-1);
    expect(messages.indexOf("onClose ran")).toBeGreaterThan(messages.indexOf("worker stopped"));
  });

  test("onClose runs after the server has closed", async () => {
    const { child, url, exited, messages } = await startFixture({ shutdownTimeoutMs: 1000 });

    const slow = fetch(`${url}/slow?ms=200`);
    await sleep(50);
    child.kill("SIGTERM");
    await slow;

    const { code } = await exited;
    expect(code).toBe(0);
    expect(messages.filter((msg) => msg !== "request completed").slice(-2)).toStrictEqual([
      "slow request finished",
      "onClose ran",
    ]);
  });

  test("stops the worker while a request is still in flight, and onClose runs after both", async () => {
    const { child, url, exited, messages } = await startFixture({ shutdownTimeoutMs: 1000 });

    const slow = fetch(`${url}/slow?ms=200`);
    await sleep(50);
    child.kill("SIGTERM");
    await slow;

    const { code } = await exited;
    expect(code).toBe(0);
    expect(messages.filter((msg) => msg !== "request completed").slice(-3)).toStrictEqual([
      "worker stopped",
      "slow request finished",
      "onClose ran",
    ]);
  });

  test("onClose still runs, and the exit code is 1, when the worker fails to stop", async () => {
    const { child, exited, messages } = await startFixture({
      shutdownTimeoutMs: 1000,
      fails: "worker",
    });

    child.kill("SIGTERM");

    const { code } = await exited;
    expect(code).toBe(1);
    expect(messages.slice(-2)).toStrictEqual(["the job worker failed to stop", "onClose ran"]);
  });

  test("logs an onClose that fails, and the exit code is 1", async () => {
    const { child, exited, messages } = await startFixture({
      shutdownTimeoutMs: 1000,
      fails: "onClose",
    });

    child.kill("SIGTERM");

    const { code } = await exited;
    expect(code).toBe(1);
    expect(messages.at(-1)).toBe("onClose failed");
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
});
