import { createServiceApp } from "@arcturus/service-runtime";
import type { Clock, Database, WithProblemDetails } from "@arcturus/service-runtime";

import type { GameServiceClient } from "./clients/game-service/game-service.ts";
import type { Config } from "./config.ts";
import type { ManifestCache } from "./game-catalogue/list-games/manifest-cache.ts";
import { gameCatalogueRouter } from "./game-catalogue/router.ts";

export interface Deps {
  config: Config;
  db: Database;
  clock: Clock;
  gameService: GameServiceClient;
  manifestCache: ManifestCache;
}

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const createApp = (deps: Deps) => {
  return createServiceApp({
    db: deps.db,
    apiPage: { ...deps.config.apiPage, title: "Tournament runner" },
  }).route("/game-catalogue", gameCatalogueRouter(deps));
};

export type AppType = WithProblemDetails<ReturnType<typeof createApp>>;
