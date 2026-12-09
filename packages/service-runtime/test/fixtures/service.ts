import { setTimeout as sleep } from "node:timers/promises";

import { z } from "zod";

import {
  createDatabase,
  createServiceApp,
  createTaskList,
  defineTask,
  log,
  startServer,
  startWorker,
} from "../../src/index.ts";
import { onTelemetryShutdown } from "../../src/telemetry/telemetry-shutdown.ts";

// A service with a real worker and database pool, for the job release tests:
// `node service.ts <connectionString> <shutdownTimeoutMs> <jobGracePeriodMs> <mode>`,
// where `mode` is `normal` or `signal-before-listen`. Its one task, `testing.wait`,
// logs `job started` and then waits `payload.ms`. With `signal-before-listen`, it
// waits for its job to start, then runs the SIGTERM listeners as soon as it has
// called `startServer`, before the server is listening.
const [connectionString = "", shutdownTimeoutMs, jobGracePeriodMs, mode] = process.argv.slice(2);

// Stands in for the telemetry entry point's flush. It takes a while, so its
// line shows only if shutdown waits for it before the process exits.
onTelemetryShutdown(async () => {
  await sleep(100);
  log.info("telemetry flushed");
});

const jobStarted = Promise.withResolvers<true>();
const waitTask = defineTask("testing.wait", z.object({ ms: z.number() }), async (_deps, { ms }) => {
  log.info("job started");
  jobStarted.resolve(true);
  await sleep(ms);
});

const { close } = await createDatabase({ connectionString });
const worker = await startWorker({ connectionString, taskList: createTaskList([waitTask], {}) });
if (mode === "signal-before-listen") {
  await jobStarted.promise;
}

const starting = startServer({
  app: createServiceApp({ worker }),
  port: 0,
  shutdownTimeoutMs: Number(shutdownTimeoutMs),
  jobGracePeriodMs: Number(jobGracePeriodMs),
  worker,
  onClose: async () => {
    await close();
    log.info("onClose ran");
  },
});
if (mode === "signal-before-listen") {
  // As in `server.ts`: a real SIGTERM can't be timed to arrive before listening.
  process.emit("SIGTERM", "SIGTERM");
}
// Not caught, as in a service's `main.ts`.
await starting;
