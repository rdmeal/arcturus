import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { silenceLog } from "../../test/capture-log.ts";
import { createRoute } from "./api-app.ts";
import { createServiceApp } from "./service-app.ts";

const statusOf = async (
  app: { request: (path: string) => Response | Promise<Response> },
  path: string,
) => {
  const response = await app.request(path);
  return response.status;
};

describe("the API page", () => {
  const ok = 200;
  const notFound = 404;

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

  const documentedApp = createServiceApp({ apiPage: { enabled: true, title: "Things" } }).openapi(
    getThingRoute,
    (c) => c.json({ id: c.req.valid("param").id }, ok),
  );

  const apiPagePaths = ["/openapi.json", "/docs", "/docs/scalar.js"];

  const document = z.object({
    info: z.object({ title: z.string(), version: z.string() }),
    paths: z.record(z.string(), z.unknown()),
  });

  const pageHtml = async () => {
    const response = await documentedApp.request("/docs");
    expect(response.status).toBe(ok);
    return response.text();
  };

  test("with the API page off, the document and the page answer 404", async () => {
    silenceLog();

    const apps = [
      createServiceApp(),
      createServiceApp({ apiPage: { enabled: false, title: "Things" } }),
    ];

    const statuses = await Promise.all(
      apps.flatMap((offApp) => apiPagePaths.map((path) => statusOf(offApp, path))),
    );

    expect(statuses).toStrictEqual(apiPagePaths.flatMap(() => [notFound, notFound]));
  });

  test("the document lists routes added after the app was created, and the health endpoints", async () => {
    silenceLog();

    const response = await documentedApp.request("/openapi.json");

    expect(response.status).toBe(ok);
    const { info, paths } = document.parse(await response.json());
    expect(info).toStrictEqual({ title: "Things", version: "unversioned" });
    expect(Object.keys(paths).toSorted()).toStrictEqual([
      "/health/live",
      "/health/ready",
      "/things/{id}",
    ]);
  });

  test("the page loads the document from the service", async () => {
    silenceLog();

    expect(await pageHtml()).toContain("/openapi.json");
  });

  test("every script the page loads is served by the service", async () => {
    silenceLog();

    const html = await pageHtml();
    const assets = [...html.matchAll(/\b(?:src|href)="(?<url>[^"]+)"/gu)].map(
      (match) => match.groups?.["url"],
    );

    expect(assets).not.toHaveLength(0);
    const responses = await Promise.all(
      assets.map(async (url) => [url, await statusOf(documentedApp, String(url))]),
    );
    expect(responses).toStrictEqual(assets.map((url) => [url, ok]));
    expect(assets.every((url) => url?.startsWith("/") === true)).toBe(true);
  });

  test("the page loads nothing from another origin", async () => {
    silenceLog();

    expect(await pageHtml()).not.toMatch(/https?:\/\//u);
  });
});
