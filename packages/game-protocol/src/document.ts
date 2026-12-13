import { OpenAPIHono } from "@hono/zod-openapi";

import { gameProtocolRoutes } from "./routes.ts";

type OpenApiDocument = ReturnType<OpenAPIHono["getOpenAPI31Document"]>;

/** The game protocol's OpenAPI document, which `openapi.json` commits: docs/patterns/protocol-package.md. */
export const gameProtocolDocument = (): OpenApiDocument => {
  // Only registered, never served, so the app needs no validation hook.
  const app = new OpenAPIHono();
  for (const route of gameProtocolRoutes) {
    app.openAPIRegistry.registerPath(route);
  }
  return app.getOpenAPI31Document({
    openapi: "3.1.0",
    info: { title: "Arcturus game protocol", version: "1" },
  });
};
