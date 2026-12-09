/**
 * The SDK's metric reader option. OTel turns metrics on by default, but they
 * stay off here unless `OTEL_METRICS_EXPORTER` is set: an empty list stops the
 * SDK from starting its metrics, and leaving the option out lets it read the
 * variable (docs/adr/0038-use-opentelemetry-for-backend-telemetry.md).
 */
export const metricReaders = (env: NodeJS.ProcessEnv): { metricReaders?: [] } =>
  env.OTEL_METRICS_EXPORTER === undefined ? { metricReaders: [] } : {};
