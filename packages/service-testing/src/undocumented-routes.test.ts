import { createRoute, createServiceApp } from "@arcturus/service-runtime";
import { Hono } from "hono";
import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { undocumentedRoutes } from "./undocumented-routes.ts";

describe("undocumentedRoutes", () => {
  const ok = 200;

  const getThingRoute = createRoute({
    method: "get",
    path: "/things/{id}",
    request: { params: z.object({ id: z.string() }) },
    responses: {
      [ok]: {
        content: { "application/json": { schema: z.object({ id: z.string() }) } },
        description: "The thing.",
      },
    },
  });

  const documentedApp = () =>
    createServiceApp({ apiPage: { enabled: true, title: "Things" } }).openapi(getThingRoute, (c) =>
      c.json({ id: c.req.valid("param").id }, ok),
    );

  test("an app whose routes are all registered with openapi has no undocumented routes", () => {
    expect(undocumentedRoutes(documentedApp())).toStrictEqual([]);
  });

  test("a plain Hono sub-app's routes are undocumented", () => {
    const plain = new Hono()
      .get("/plain", (c) => c.text("plain"))
      .post("/plain", (c) => c.text("x"));
    const app = documentedApp().route("/", plain);

    expect(undocumentedRoutes(app).toSorted()).toStrictEqual(["GET /plain", "POST /plain"]);
  });

  test("a path parameter matches its documented form", () => {
    const app = documentedApp();

    expect(app.routes.some(({ path }) => path === "/things/:id")).toBe(true);
    expect(undocumentedRoutes(app)).not.toContain("GET /things/{id}");
    expect(undocumentedRoutes(app)).not.toContain("GET /things/:id");
  });
});
