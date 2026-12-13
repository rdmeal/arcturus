import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { silenceLog } from "../../test/capture-log.ts";
import { problemResponses } from "../errors/problem-details.ts";
import { createApiApp, createRoute } from "./api-app.ts";
import { createServiceApp } from "./service-app.ts";

const ok = 200;

const thing = z.object({ name: z.string().min(1), size: z.number() });

const postThingRoute = createRoute({
  method: "post",
  path: "/things",
  request: { body: { content: { "application/json": { schema: thing } }, required: true } },
  responses: {
    [ok]: {
      content: { "application/json": { schema: z.object({ name: z.string() }) } },
      description: "The thing's name.",
    },
  },
});

const app = createServiceApp().route(
  "/",
  createApiApp().openapi(postThingRoute, (c) => c.json({ name: c.req.valid("json").name }, ok)),
);

const postThing = (body: string, contentType = "application/json") =>
  app.request("/things", { method: "POST", headers: { "content-type": contentType }, body });

const invalidRequest = {
  type: "about:blank",
  title: "Bad Request",
  status: 400,
  detail: "The request is not valid.",
  code: "invalid-request",
};

const problemWithIssues = z.looseObject({
  issues: z.array(z.object({ path: z.string(), code: z.string(), message: z.string() })),
});

describe("an API app's request validation", () => {
  test("an invalid body answers 400 problem details whose issues carry zod's codes", async () => {
    silenceLog();

    const response = await postThing(JSON.stringify({ name: "", size: "large" }));

    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    const { issues, ...body } = problemWithIssues.parse(await response.json());
    expect(body).toStrictEqual(invalidRequest);
    // zod writes the messages; only their presence is the service's behaviour.
    expect(issues.map(({ path, code }) => ({ path, code }))).toStrictEqual([
      { path: "name", code: "too_small" },
      { path: "size", code: "invalid_type" },
    ]);
    expect(issues.every(({ message }) => message.length > 0)).toBe(true);
  });

  test("a body that isn't JSON answers 400 problem details without issues", async () => {
    silenceLog();

    const response = await postThing("{ not json");

    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual(invalidRequest);
  });

  test("a body without a JSON content type answers 400 problem details without issues", async () => {
    silenceLog();

    const response = await postThing(JSON.stringify({ name: "box", size: 3 }), "text/plain");

    expect(response.status).toBe(400);
    expect(await response.json()).toStrictEqual(invalidRequest);
  });

  test("a request with no body answers 400 problem details with issues", async () => {
    silenceLog();

    const response = await app.request("/things", { method: "POST" });

    expect(response.status).toBe(400);
    const { issues, ...body } = problemWithIssues.parse(await response.json());
    expect(body).toStrictEqual(invalidRequest);
    expect(issues.map(({ path, code }) => ({ path, code }))).toStrictEqual([
      { path: "name", code: "invalid_type" },
      { path: "size", code: "invalid_type" },
    ]);
  });

  test("a valid body reaches the handler with its parsed input", async () => {
    silenceLog();

    const response = await postThing(JSON.stringify({ name: "box", size: 3 }));

    expect(response.status).toBe(ok);
    expect(await response.json()).toStrictEqual({ name: "box" });
  });
});

describe("an API app's document", () => {
  test("a route's declared problem responses appear in its document as problem details", () => {
    const getThingRoute = createRoute({
      method: "get",
      path: "/thing",
      responses: { [ok]: { description: "The thing." }, ...problemResponses(400, 404) },
    });
    const documented = createApiApp().openapi(getThingRoute, (c) => c.body(null, ok));

    const { paths } = documented.getOpenAPI31Document({
      openapi: "3.1.0",
      info: { title: "Things", version: "1" },
    });

    const problemResponse = z.object({
      description: z.string(),
      content: z.object({
        "application/problem+json": z.object({
          schema: z.looseObject({ properties: z.record(z.string(), z.unknown()) }),
        }),
      }),
    });
    const responses = z
      .strictObject({
        200: z.object({ description: z.string() }),
        400: problemResponse,
        404: problemResponse,
      })
      .parse(paths?.["/thing"]?.get?.responses);
    expect(
      [responses[400], responses[404]].map(({ content }) =>
        Object.keys(content["application/problem+json"].schema.properties),
      ),
    ).toStrictEqual([
      ["type", "title", "status", "detail", "code", "issues"],
      ["type", "title", "status", "detail", "code", "issues"],
    ]);
  });
});
