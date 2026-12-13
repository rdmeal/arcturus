import type { createServiceApp } from "@arcturus/service-runtime";
import type { Hono } from "hono";

type DocumentedApp = Pick<ReturnType<typeof createServiceApp>, "routes" | "getOpenAPI31Document">;

// A service's `AppType` is a plain Hono type, though every service's app is built by `createServiceApp`.
const isDocumented = (app: Pick<Hono, "routes">): app is DocumentedApp =>
  "getOpenAPI31Document" in app;

// The API page serves these itself; they are not part of the documented API.
const apiPagePaths = new Set(["/openapi.json", "/docs", "/docs/scalar.js"]);

const toDocumentPath = (path: string): string =>
  path.replaceAll(/:(?<name>\w+)(?:\{[^}]*\})?\??/gu, "{$<name>}");

/**
 * The routes `app` serves that its OpenAPI document leaves out, as
 * `"<METHOD> <path>"`: a route mounted on a plain Hono app, not one built
 * with `createRoute`. Middleware and the API page's own routes are skipped.
 */
export const undocumentedRoutes = (app: Pick<Hono, "routes">): string[] => {
  if (!isDocumented(app)) {
    throw new TypeError("undocumentedRoutes needs an app built by createServiceApp");
  }
  const { paths = {} } = app.getOpenAPI31Document({
    openapi: "3.1.0",
    info: { title: "undocumented-routes", version: "unversioned" },
  });

  return app.routes
    .filter(({ method, path }) => method !== "ALL" && !apiPagePaths.has(path))
    .map(({ method, path }) => ({ method, path: toDocumentPath(path) }))
    .filter(({ method, path }) => {
      const operations: object = paths[path] ?? {};
      return !Object.hasOwn(operations, method.toLowerCase());
    })
    .map(({ method, path }) => `${method} ${path}`);
};
