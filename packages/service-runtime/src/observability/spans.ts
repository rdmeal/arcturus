import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { Span } from "@opentelemetry/api";

import { currentContextFields, spanAttributes } from "./context.ts";

export const tracer = trace.getTracer("@arcturus/service-runtime");

export const recordFailure = (span: Span, error: unknown): void => {
  span.recordException(error instanceof Error ? error : String(error));
  span.setStatus({ code: SpanStatusCode.ERROR });
};

/**
 * Runs `fn` in a span of its own, carrying the current context fields, for
 * slow work that no request, job, query or outbound call span already covers
 * (docs/patterns/observability.md).
 */
export const withSpan = <T>(name: string, fn: () => Promise<T>): Promise<T> =>
  tracer.startActiveSpan(
    name,
    { attributes: spanAttributes(currentContextFields()) },
    async (span) => {
      try {
        return await fn();
      } catch (error) {
        recordFailure(span, error);
        throw error;
      } finally {
        span.end();
      }
    },
  );
