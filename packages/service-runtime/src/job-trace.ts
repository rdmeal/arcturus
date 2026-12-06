import {
  defaultTextMapGetter,
  defaultTextMapSetter,
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import type { Context, Span } from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";

/**
 * The payload key `addJob` stores trace context in, so no payload schema may
 * define it (docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md).
 */
export const traceKey = "_trace";

// Always W3C, whatever `OTEL_PROPAGATORS` sets for HTTP, because the stored
// context outlives the process that wrote it, and works without the SDK.
const propagator = new W3CTraceContextPropagator();

const tracer = trace.getTracer("@arcturus/service-runtime");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** `payload` with the trace context of `cause` under the reserved key, if there is any. */
export const withTraceContext = (payload: unknown, cause: Context): unknown => {
  const carrier: Record<string, string> = {};
  propagator.inject(cause, carrier, defaultTextMapSetter);
  return isRecord(payload) && Object.keys(carrier).length > 0
    ? { ...payload, [traceKey]: carrier }
    : payload;
};

export const withoutTraceKey = (payload: unknown): unknown => {
  if (!isRecord(payload) || !Object.hasOwn(payload, traceKey)) {
    return payload;
  }
  const { [traceKey]: _trace, ...rest } = payload;
  return rest;
};

const storedTraceContext = (payload: unknown): Context => {
  const carrier = isRecord(payload) ? payload[traceKey] : undefined;
  return propagator.extract(ROOT_CONTEXT, isRecord(carrier) ? carrier : {}, defaultTextMapGetter);
};

/**
 * Runs one attempt of a job in a consumer span that continues the trace
 * stored in its payload, or starts a trace of its own when there is none.
 * Each attempt continues the same stored context, so retries are siblings.
 */
export const inJobSpan = (
  taskName: string,
  payload: unknown,
  fn: (span: Span) => Promise<void>,
): Promise<void> =>
  tracer.startActiveSpan(
    `process ${taskName}`,
    { kind: SpanKind.CONSUMER },
    storedTraceContext(payload),
    async (span) => {
      try {
        await fn(span);
      } finally {
        span.end();
      }
    },
  );

export const recordFailure = (span: Span, error: unknown): void => {
  span.recordException(error instanceof Error ? error : String(error));
  span.setStatus({ code: SpanStatusCode.ERROR });
};
