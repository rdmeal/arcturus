import { createServer } from "node:http";

import { getRequestListener } from "@hono/node-server";

import { defaultJobGracePeriodMs } from "./jobs/worker.ts";
import type { Worker } from "./jobs/worker.ts";
import { log } from "./observability/log.ts";
import { shutdownTelemetry } from "./telemetry/telemetry-shutdown.ts";

const idleSweepIntervalMs = 20;

/**
 * Serves `app`, resolving once it is listening. On SIGTERM or SIGINT, from the
 * moment it is called, it shuts down gracefully, so the process exits 0 once
 * nothing is left running, or it exits 1 if that outlasts `shutdownTimeoutMs`. `worker` is stopped while the
 * server drains its requests, and its jobs get `jobGracePeriodMs` to finish.
 * Any still running then are released, and once shutdown has finished, the
 * process exits at once, so their code stops running.
 * `onClose` runs once both have finished, to release what requests and jobs
 * used, such as the database pool, and telemetry is flushed last, so the
 * shutdown's own spans and logs are sent. If the server can't listen, the worker,
 * `onClose` and telemetry are closed the same way, and it rejects. If a signal shuts it down before it is
 * listening, it resolves to nothing, because that is a clean stop, not a
 * failure for the caller to handle.
 */
export const startServer = (options: {
  app: { fetch: (req: Request) => Response | Promise<Response> };
  port: number;
  shutdownTimeoutMs?: number;
  /** With a `worker`, less than `shutdownTimeoutMs`, so that jobs still running can be released in time. */
  jobGracePeriodMs?: number;
  worker?: Worker;
  onClose?: () => Promise<void>;
}): Promise<{ port: number; close: () => Promise<void> } | void> => {
  const {
    app,
    port,
    shutdownTimeoutMs = 10_000,
    jobGracePeriodMs = defaultJobGracePeriodMs,
    worker,
    onClose,
  } = options;
  if (worker !== undefined && jobGracePeriodMs >= shutdownTimeoutMs) {
    throw new Error(
      `jobGracePeriodMs (${String(jobGracePeriodMs)}) must be less than shutdownTimeoutMs (${String(shutdownTimeoutMs)})`,
    );
  }
  // Built here rather than by `serve`, whose return type includes HTTP/2
  // servers, which have no `closeIdleConnections`.
  const listener = getRequestListener(app.fetch);
  const server = createServer((incoming, outgoing) => {
    // The listener catches a failed request and answers it itself, as it does under `serve`.
    void listener(incoming, outgoing);
  });

  const stopWorker = async () => {
    try {
      await worker?.stop({ gracePeriodMs: jobGracePeriodMs });
    } catch (error) {
      log.error({ err: error }, "the job worker failed to stop");
      process.exitCode = 1;
    }
  };

  const runOnClose = async () => {
    try {
      await onClose?.();
    } catch (error) {
      log.error({ err: error }, "onClose failed");
      process.exitCode = 1;
    }
  };

  // Ends the start without a server, until the server is listening.
  let endStart: (() => void) | undefined;
  let closing: Promise<void> | undefined;
  let telemetryHoldsProcess = false;
  const close = () => {
    closing ??= (async () => {
      log.info("shutting down");
      const stopped = new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
      // A connection that finishes its request stays open (keep-alive), so
      // keep closing connections as they go idle until none are left.
      const sweep = setInterval(() => {
        server.closeIdleConnections();
      }, idleSweepIntervalMs);
      server.closeIdleConnections();
      await Promise.all([stopped, stopWorker()]);
      clearInterval(sweep);
      await runOnClose();
      // Before the exit that follows released jobs, which would cut it off.
      telemetryHoldsProcess = (await shutdownTelemetry()) === "timed-out";
      endStart?.();
    })();
    return closing;
  };

  const shutdown = () => {
    const timer = setTimeout(() => {
      // oxlint-disable-next-line unicorn/no-process-exit -- something outlasted the timeout and holds the event loop, so the process can't drain and exit by itself
      process.exit(1);
    }, shutdownTimeoutMs);
    timer.unref();
    void (async () => {
      await close();
      // A released job's code holds the process open, and must not carry on,
      // and so does a flush that gave up, retrying a collector that is down.
      // Otherwise there's no exit: the process exits once its output and
      // telemetry have flushed.
      if (worker?.hasReleasedJobs() === true || telemetryHoldsProcess) {
        // oxlint-disable-next-line unicorn/no-process-exit -- a released job's code, or a flush that gave up, holds the event loop, and only exiting stops it
        process.exit();
      }
    })();
  };

  // Registered before listening, so a signal sent once the caller has started
  // its worker, before the server is listening, still shuts both down.
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);

  return new Promise((resolve, reject) => {
    endStart = () => {
      resolve();
    };
    const fail = async (error: Error) => {
      process.off("SIGTERM", shutdown);
      process.off("SIGINT", shutdown);
      await stopWorker();
      await runOnClose();
      // So the telemetry of a service that can't start is sent. The caller
      // exits on the rejection, so a flush that gave up holds nothing open.
      await shutdownTelemetry();
      reject(error);
    };
    const onError = (error: Error) => {
      void fail(error);
    };
    server.once("error", onError);
    server.listen(port, () => {
      server.off("error", onError);
      endStart = undefined;
      const address = server.address();
      if (address === null || typeof address === "string") {
        reject(new Error(`Expected a TCP address, got ${String(address)}`));
        return;
      }
      log.info({ port: address.port }, "listening");
      resolve({ port: address.port, close });
    });
  });
};
