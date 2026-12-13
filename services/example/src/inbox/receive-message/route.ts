import { createApiApp, createRoute, problemResponses } from "@arcturus/service-runtime";

import type { Deps } from "../../app.ts";
import { receiveMessage } from "./handler.ts";
import { receiveMessageInput } from "./schemas.ts";

const noContent = 204;
const badRequest = 400;

export const receiveMessageRouteConfig = createRoute({
  method: "post",
  path: "/receive-message",
  request: {
    body: { content: { "application/json": { schema: receiveMessageInput } }, required: true },
  },
  responses: {
    [noContent]: { description: "The message is stored, or was already." },
    ...problemResponses(badRequest),
  },
});

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const receiveMessageRoute = (deps: Deps) => {
  return createApiApp().openapi(receiveMessageRouteConfig, async (c) => {
    await receiveMessage(deps, c.req.valid("json"));
    return c.body(null, noContent);
  });
};
