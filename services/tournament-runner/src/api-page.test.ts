import { undocumentedRoutes } from "@arcturus/service-testing";
import { describe, expect } from "vite-plus/test";
import { z } from "zod";

import { test } from "./test/test.ts";

const ok = 200;

const document = z.object({ paths: z.record(z.string(), z.unknown()) });

describe("the API page", () => {
  test("the document lists every route the service serves", async ({ app }) => {
    const response = await app.request("/openapi.json");

    expect(response.status).toBe(ok);
    const { paths } = document.parse(await response.json());
    expect(Object.keys(paths).toSorted()).toStrictEqual([
      "/game-catalogue/list-games",
      "/health/live",
      "/health/ready",
    ]);
    expect(undocumentedRoutes(app)).toStrictEqual([]);
  });
});
