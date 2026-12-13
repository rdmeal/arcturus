import { createApiApp, createRoute } from "@arcturus/service-runtime";

import type { Deps } from "../../app.ts";
import { listReceivedMessages } from "./handler.ts";
import { listReceivedMessagesOutput } from "./schemas.ts";

const ok = 200;

export const listReceivedMessagesRouteConfig = createRoute({
  method: "get",
  path: "/list-received-messages",
  responses: {
    [ok]: {
      content: { "application/json": { schema: listReceivedMessagesOutput } },
      description: "Every message received, oldest first.",
    },
  },
});

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const listReceivedMessagesRoute = (deps: Deps) => {
  return createApiApp().openapi(listReceivedMessagesRouteConfig, async (c) => {
    const output = await listReceivedMessages(deps);
    return c.json(listReceivedMessagesOutput.parse(output), ok);
  });
};
