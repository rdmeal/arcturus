import { setTimeout as sleep } from "node:timers/promises";

import { createServiceApp, log, startServer } from "../../src/index.ts";

// A tiny service for the shutdown tests: `node server.ts <shutdownTimeoutMs> <succeeds|fails>`,
// where the last argument says how its worker stops.
// It logs `listening` with the bound port, which the tests read from stdout.
const shutdownTimeoutMs = Number(process.argv[2]);
const workerStopFails = process.argv[3] === "fails";

const app = createServiceApp().get("/slow", async (c) => {
  await sleep(Number(c.req.query("ms")));
  log.info("slow request finished");
  return c.json({ status: "done" });
});

await startServer({
  app,
  port: 0,
  shutdownTimeoutMs,
  worker: {
    isRunning: () => true,
    stop: () => {
      if (workerStopFails) {
        return Promise.reject(new Error("the worker didn't stop"));
      }
      log.info("worker stopped");
      return Promise.resolve();
    },
  },
  onClose: () => {
    log.info("onClose ran");
    return Promise.resolve();
  },
});
