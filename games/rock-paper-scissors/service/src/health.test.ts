import { describe, expect } from "vite-plus/test";

import { test } from "./test/test.ts";

describe("GET /health/live", () => {
  test("the service is live", async ({ client }) => {
    const response = await client.health.live.$get();

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "live" });
  });
});

describe("GET /health/ready", () => {
  test("the service is ready", async ({ client }) => {
    const response = await client.health.ready.$get();

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({ status: "ready" });
  });
});
