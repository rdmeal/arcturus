import { setTimeout as sleep } from "node:timers/promises";

import { createServiceApp, log, startServer } from "../../src/index.ts";

// A tiny service for the shutdown tests: `node server.ts <shutdownTimeoutMs> <fails>`,
// where the last argument says what fails as it shuts down: `nothing`, `worker` or `onClose`.
// It logs `listening` with the bound port, which the tests read from stdout.
const shutdownTimeoutMs = Number(process.argv[2]);
const fails = process.argv[3];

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
      if (fails === "worker") {
        return Promise.reject(new Error("the worker didn't stop"));
      }
      log.info("worker stopped");
      return Promise.resolve();
    },
  },
  onClose: () => {
    if (fails === "onClose") {
      return Promise.reject(new Error("onClose went wrong"));
    }
    log.info("onClose ran");
    return Promise.resolve();
  },
});
