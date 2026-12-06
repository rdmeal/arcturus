import { createServer } from "node:http";

import { getRequestListener } from "@hono/node-server";

import { log } from "./log.ts";
import type { Worker } from "./worker.ts";

const idleSweepIntervalMs = 20;

/**
 * Serves `app`, resolving once it is listening. On SIGTERM or SIGINT, from the
 * moment it is called, it shuts down gracefully, so the process exits 0 once nothing is left running, or it
 * exits 1 if that outlasts `shutdownTimeoutMs`. `worker` is stopped while the
 * server drains its requests, so its jobs have the whole timeout to finish.
 * `onClose` runs once both have finished, to release what requests and jobs
 * used, such as the database pool. If the server can't listen, both are closed
 * the same way, and it rejects. It also rejects if a signal shuts it down
 * before it is listening.
 */
export const startServer = (options: {
  app: { fetch: (req: Request) => Response | Promise<Response> };
  port: number;
  shutdownTimeoutMs?: number;
  worker?: Worker;
  onClose?: () => Promise<void>;
}): Promise<{ port: number; close: () => Promise<void> }> => {
  const { app, port, shutdownTimeoutMs = 10_000, worker, onClose } = options;
  // Built here rather than by `serve`, whose return type includes HTTP/2
  // servers, which have no `closeIdleConnections`.
  const listener = getRequestListener(app.fetch);
  const server = createServer((incoming, outgoing) => {
    // The listener catches a failed request and answers it itself, as it does under `serve`.
    void listener(incoming, outgoing);
  });

  const stopWorker = async () => {
    try {
      await worker?.stop();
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

  // Rejects the start, until the server is listening.
  let rejectStart: ((error: Error) => void) | undefined;
  let closing: Promise<void> | undefined;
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
      rejectStart?.(new Error("The server shut down before it was listening"));
    })();
    return closing;
  };

  const shutdown = () => {
    const timer = setTimeout(() => {
      // oxlint-disable-next-line unicorn/no-process-exit -- something outlasted the timeout and holds the event loop, so the process can't drain and exit by itself
      process.exit(1);
    }, shutdownTimeoutMs);
    timer.unref();
    // No exit after a clean close: the process exits once its output and telemetry have flushed.
    void close();
  };

  // Registered before listening, so a signal sent once the caller has started
  // its worker, before the server is listening, still shuts both down.
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);

  return new Promise((resolve, reject) => {
    rejectStart = reject;
    const fail = async (error: Error) => {
      process.off("SIGTERM", shutdown);
      process.off("SIGINT", shutdown);
      await stopWorker();
      await runOnClose();
      reject(error);
    };
    const onError = (error: Error) => {
      void fail(error);
    };
    server.once("error", onError);
    server.listen(port, () => {
      server.off("error", onError);
      rejectStart = undefined;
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
