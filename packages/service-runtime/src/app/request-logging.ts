import { performance } from "node:perf_hooks";

import { trace } from "@opentelemetry/api";
import { ATTR_HTTP_ROUTE } from "@opentelemetry/semantic-conventions";
import type { MiddlewareHandler } from "hono";
import { matchedRoutes } from "hono/route";

import { withContextFields } from "../observability/context.ts";
import { log } from "../observability/log.ts";

const MICROSECONDS_PER_MS = 1000;

const roundToMicroseconds = (ms: number): number =>
  Math.round(ms * MICROSECONDS_PER_MS) / MICROSECONDS_PER_MS;

/**
 * Opens a context scope for each request, names its server span after the
 * matched route, and logs one line for it when it completes.
 */
export const requestLogging = (): MiddlewareHandler => {
  const middleware: MiddlewareHandler = (c, next) =>
    withContextFields(async () => {
      const start = performance.now();
      await next();
      const durationMs = roundToMicroseconds(performance.now() - start);

      // When nothing else matched, the last matched route is this middleware's own `/*`.
      const last = matchedRoutes(c).at(-1);
      const route = last === undefined || last.handler === middleware ? undefined : last.path;
      if (route !== undefined) {
        trace
          .getActiveSpan()
          ?.updateName(`${c.req.method} ${route}`)
          .setAttribute(ATTR_HTTP_ROUTE, route);
      }
      // Probes call the health endpoints every few seconds, and would drown the other lines.
      const level = route?.startsWith("/health/") === true ? "debug" : "info";

      log[level](
        { method: c.req.method, route, status: c.res.status, durationMs },
        "request completed",
      );
    });
  return middleware;
};
