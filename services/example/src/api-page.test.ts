import { undocumentedRoutes } from "@arcturus/service-testing";
import { describe, expect } from "vite-plus/test";
import { z } from "zod";

import { test } from "./test/test.ts";

const ok = 200;

const jsonSchema = z.object({
  content: z.object({ "application/json": z.object({ schema: z.looseObject({}) }) }),
});

const document = z.object({
  info: z.object({ title: z.string() }),
  paths: z.record(z.string(), z.unknown()),
});

const sendMessageOperation = z.object({
  paths: z.object({
    "/messaging/send-message": z.object({
      post: z.object({
        requestBody: jsonSchema,
        responses: z.object({ 201: jsonSchema }),
      }),
    }),
  }),
});

describe("the API page", () => {
  test("the document lists every route the service serves", async ({ app }) => {
    const response = await app.request("/openapi.json");

    expect(response.status).toBe(ok);
    const { info, paths } = document.parse(await response.json());
    expect(info.title).toBe("Example service");
    expect(Object.keys(paths).toSorted()).toStrictEqual([
      "/health/live",
      "/health/ready",
      "/inbox/list-received-messages",
      "/inbox/receive-message",
      "/messaging/get-message",
      "/messaging/send-message",
    ]);
    expect(undocumentedRoutes(app)).toStrictEqual([]);
  });

  test("the document carries a route's request and response schemas", async ({ app }) => {
    const response = await app.request("/openapi.json");

    expect(response.status).toBe(ok);
    // Parsing proves both schemas are there; their content is zod's to generate.
    expect(sendMessageOperation.safeParse(await response.json()).error).toBeUndefined();
  });

  test("the page is served and loads the service's document", async ({ app }) => {
    const response = await app.request("/docs");

    expect(response.status).toBe(ok);
    expect(await response.text()).toContain('"url": "/openapi.json"');
  });
});
