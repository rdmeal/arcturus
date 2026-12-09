import { log } from "../observability/log.ts";

/**
 * How long shutdown waits for telemetry to be sent. With the collector down,
 * the exporter retries for about 8 seconds before giving up.
 */
export const telemetryFlushTimeLimitMs = 2000;

let shutdown: (() => Promise<void>) | undefined;

/**
 * Sets how telemetry is flushed and shut down at the end of a graceful
 * shutdown. Only the telemetry entry point calls it, so without the SDK, as
 * in tests, shutting down telemetry does nothing.
 */
export const onTelemetryShutdown = (fn: () => Promise<void>): void => {
  shutdown = fn;
};

/**
 * Never fails the shutdown, and gives up after `telemetryFlushTimeLimitMs`:
 * telemetry that can't be sent, with the collector down, is lost, and the
 * service carries on as it does while running. Resolves to `timed-out` when it
 * gave up, because the flush still holds the process open.
 */
export const shutdownTelemetry = async (): Promise<"finished" | "timed-out"> => {
  if (shutdown === undefined) {
    return "finished";
  }
  const timeLimit = Promise.withResolvers<"timed-out">();
  const timer = setTimeout(() => {
    timeLimit.resolve("timed-out");
  }, telemetryFlushTimeLimitMs);
  try {
    const outcome = await Promise.race([
      shutdown().then(() => "finished" as const),
      timeLimit.promise,
    ]);
    if (outcome === "timed-out") {
      log.warn({ timeLimitMs: telemetryFlushTimeLimitMs }, "telemetry wasn't sent in time");
    }
    return outcome;
  } catch (error) {
    log.error({ err: error }, "telemetry failed to shut down");
    return "finished";
  } finally {
    clearTimeout(timer);
  }
};
