import { createApiApp, createRoute, problemResponses } from "@arcturus/service-runtime";

import type { Deps } from "../../app.ts";
import { getMessage } from "./handler.ts";
import { getMessageInput, getMessageOutput } from "./schemas.ts";

const ok = 200;
const badRequest = 400;
const notFound = 404;

export const getMessageRouteConfig = createRoute({
  method: "get",
  path: "/get-message",
  request: { query: getMessageInput },
  responses: {
    [ok]: {
      content: { "application/json": { schema: getMessageOutput } },
      description: "The message.",
    },
    ...problemResponses(badRequest, notFound),
  },
});

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const getMessageRoute = (deps: Deps) => {
  return createApiApp().openapi(getMessageRouteConfig, async (c) => {
    const output = await getMessage(deps, c.req.valid("query"));
    return c.json(getMessageOutput.parse(output), ok);
  });
};
