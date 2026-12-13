import { createApiApp, createRoute } from "@arcturus/service-runtime";

import type { Deps } from "../../app.ts";
import { listGames } from "./handler.ts";
import { createManifestCache } from "./manifest-cache.ts";
import { listGamesOutput } from "./schemas.ts";

const ok = 200;

export const listGamesRouteConfig = createRoute({
  method: "get",
  path: "/list-games",
  responses: {
    [ok]: {
      content: { "application/json": { schema: listGamesOutput } },
      description: "Every game in the operator config, in its order, with whether it is available.",
    },
  },
});

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const listGamesRoute = (deps: Deps) => {
  // One cache for the app's life, so every request shares it.
  const manifestCache = createManifestCache();
  return createApiApp().openapi(listGamesRouteConfig, async (c) => {
    const output = await listGames({ ...deps, manifestCache });
    return c.json(listGamesOutput.parse(output), ok);
  });
};
