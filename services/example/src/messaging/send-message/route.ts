import { createApiApp, createRoute, problemResponses } from "@arcturus/service-runtime";

import type { Deps } from "../../app.ts";
import { sendMessage } from "./handler.ts";
import { sendMessageInput, sendMessageOutput } from "./schemas.ts";

const created = 201;
const badRequest = 400;

export const sendMessageRouteConfig = createRoute({
  method: "post",
  path: "/send-message",
  request: {
    body: { content: { "application/json": { schema: sendMessageInput } }, required: true },
  },
  responses: {
    [created]: {
      content: { "application/json": { schema: sendMessageOutput } },
      description: "The message is stored and queued for delivery.",
    },
    ...problemResponses(badRequest),
  },
});

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const sendMessageRoute = (deps: Deps) => {
  return createApiApp().openapi(sendMessageRouteConfig, async (c) => {
    const output = await sendMessage(deps, c.req.valid("json"));
    return c.json(sendMessageOutput.parse(output), created);
  });
};
