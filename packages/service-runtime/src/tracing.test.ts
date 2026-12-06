import type { AddressInfo } from "node:net";

import { serve } from "@hono/node-server";
import { SpanKind, trace } from "@opentelemetry/api";
import type { Hono } from "hono";
import { describe, expect, onTestFinished, test } from "vite-plus/test";

import { recordSpans } from "../test/span-recorder.ts";
import { withContextFields } from "./context.ts";
import { annotate, createServiceApp } from "./index.ts";

/** Serves `app` on a free port for the rest of the test, and returns its base URL. */
const serveApp = async (app: Pick<Hono, "fetch">): Promise<string> => {
  const listening = Promise.withResolvers<AddressInfo>();
  const server = serve({ fetch: app.fetch, port: 0 }, (info) => {
    listening.resolve(info);
  });
  onTestFinished(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  );
  const { port } = await listening.promise;
  return `http://localhost:${String(port)}`;
};

describe("the span recorder", () => {
  test("records a served request's server span and its fetch's client span", async () => {
    const spans = recordSpans();
    const baseUrl = await serveApp(createServiceApp());

    await fetch(`${baseUrl}/health/live`);

    const kinds = spans().map((span) => span.kind);
    expect(kinds).toContain(SpanKind.SERVER);
    expect(kinds).toContain(SpanKind.CLIENT);
  });
});

describe("annotate", () => {
  test("annotated fields reach the active span", async () => {
    const spans = recordSpans();

    await trace.getTracer("test").startActiveSpan("work", (span) =>
      withContextFields(() => {
        annotate({ matchId: "match-1", seat: 2 });
        span.end();
        return Promise.resolve();
      }),
    );

    expect(spans()[0]?.attributes).toMatchObject({
      "arcturus.match_id": "match-1",
      "arcturus.seat": 2,
    });
  });
});
