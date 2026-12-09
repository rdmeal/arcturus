import { setTimeout as sleep } from "node:timers/promises";

import { createServiceApp, log, startServer } from "../../src/index.ts";
import { onTelemetryShutdown } from "../../src/telemetry/telemetry-shutdown.ts";

// A tiny service for the shutdown tests: `node server.ts <shutdownTimeoutMs> <fails> [signal-before-listen]`,
// where `fails` says what fails as it shuts down: `nothing`, `worker`, `onClose` or `telemetry`.
// With `signal-before-listen`, it runs the SIGTERM listeners as soon as it has called `startServer`.
// It logs `listening` with the bound port, which the tests read from stdout.
const shutdownTimeoutMs = Number(process.argv[2]);
const fails = process.argv[3];
const signalBeforeListen = process.argv[4] === "signal-before-listen";

// Stands in for the telemetry entry point's flush. It takes a while, so its
// line shows only if shutdown waits for it before the process exits. With
// `telemetry`, it stands in for an exporter retrying a collector that is down:
// it outlasts every time limit, and its timer holds the process open.
onTelemetryShutdown(async () => {
  await sleep(fails === "telemetry" ? 60_000 : 100);
  log.info("telemetry flushed");
});

const app = createServiceApp().get("/slow", async (c) => {
  await sleep(Number(c.req.query("ms")));
  log.info("slow request finished");
  return c.json({ status: "done" });
});

const starting = startServer({
  app,
  port: 0,
  shutdownTimeoutMs,
  // With a worker, it must be shorter than the time limit. The fake worker doesn't use it.
  jobGracePeriodMs: shutdownTimeoutMs / 2,
  worker: {
    isRunning: () => true,
    hasReleasedJobs: () => false,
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
if (signalBeforeListen) {
  // What a real SIGTERM runs, at a moment a real one can't be timed: before the
  // server is listening. A real one sent before any listener exists ends the
  // process at once.
  process.emit("SIGTERM", "SIGTERM");
}
// Not caught, as in a service's `main.ts`.
await starting;
