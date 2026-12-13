import { createRoute } from "@hono/zod-openapi";

import { gameManifest } from "./manifest.ts";

const ok = 200;

export const getManifestRouteConfig = createRoute({
  method: "get",
  path: "/get-manifest",
  summary: "Get the game's manifest",
  responses: {
    [ok]: {
      content: { "application/json": { schema: gameManifest } },
      description: "The game manifest.",
    },
  },
});
