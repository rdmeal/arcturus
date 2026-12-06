import { SpanKind, trace } from "@opentelemetry/api";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { ATTR_HTTP_ROUTE } from "@opentelemetry/semantic-conventions";
import { describe, expect, test } from "vite-plus/test";

import { serveApp } from "../test/serve-app.ts";
import { recordSpans } from "../test/span-recorder.ts";
import { withContextFields } from "./context.ts";
import { annotate, createServiceApp } from "./index.ts";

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

const serverSpans = (spans: ReadableSpan[]) =>
  spans.filter((span) => span.kind === SpanKind.SERVER);

describe("server spans", () => {
  test("a server span is named after the matched route, with http.route set", async () => {
    const spans = recordSpans();
    const app = createServiceApp().get("/things/:thingId", (c) => c.text("a thing"));
    const baseUrl = await serveApp(app);

    await fetch(`${baseUrl}/things/thing-1`);

    expect(serverSpans(spans())).toMatchObject([
      { name: "GET /things/:thingId", attributes: { [ATTR_HTTP_ROUTE]: "/things/:thingId" } },
    ]);
  });

  test("an unmatched request's span keeps its name and has no http.route", async () => {
    const spans = recordSpans();
    const baseUrl = await serveApp(createServiceApp());

    await fetch(`${baseUrl}/nowhere`);

    const [span] = serverSpans(spans());
    expect(span?.name).toBe("GET");
    expect(span?.attributes).not.toHaveProperty(ATTR_HTTP_ROUTE);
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
