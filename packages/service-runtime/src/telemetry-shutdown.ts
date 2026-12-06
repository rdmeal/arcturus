import { log } from "./log.ts";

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
 * Never fails the shutdown: telemetry that can't be sent, with the collector
 * down, is lost, and the service carries on as it does while running.
 */
export const shutdownTelemetry = async (): Promise<void> => {
  try {
    await shutdown?.();
  } catch (error) {
    log.error({ err: error }, "telemetry failed to shut down");
  }
};
