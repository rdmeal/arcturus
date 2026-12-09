import { describe, expect, test } from "vite-plus/test";

import { metricReaders } from "./metric-readers.ts";

describe("metricReaders", () => {
  test("metrics are off unless OTEL_METRICS_EXPORTER is set", () => {
    expect(metricReaders({})).toStrictEqual({ metricReaders: [] });
  });

  test("with OTEL_METRICS_EXPORTER set, the SDK reads it", () => {
    expect(metricReaders({ OTEL_METRICS_EXPORTER: "otlp" })).toStrictEqual({});
  });
});
