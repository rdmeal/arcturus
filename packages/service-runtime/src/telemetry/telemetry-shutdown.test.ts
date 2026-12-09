import { describe, expect, onTestFinished, test } from "vite-plus/test";

import { occupyPort } from "../../test/occupy-port.ts";
import { createServiceApp, startServer } from "../index.ts";
import { onTelemetryShutdown } from "./telemetry-shutdown.ts";

describe("shutting down telemetry", () => {
  test("a start that fails flushes telemetry after onClose", async () => {
    const port = await occupyPort();
    const closed: string[] = [];
    onTelemetryShutdown(() => {
      closed.push("telemetry");
      return Promise.resolve();
    });
    onTestFinished(() => {
      onTelemetryShutdown(() => Promise.resolve());
    });

    const starting = startServer({
      app: createServiceApp(),
      port,
      onClose: () => {
        closed.push("onClose");
        return Promise.resolve();
      },
    });

    await expect(starting).rejects.toThrow("EADDRINUSE");
    expect(closed).toStrictEqual(["onClose", "telemetry"]);
  });
});
