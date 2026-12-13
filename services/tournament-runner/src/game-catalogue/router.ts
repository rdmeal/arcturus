import { createApiApp } from "@arcturus/service-runtime";

import type { Deps } from "../app.ts";
import { listGamesRoute } from "./list-games/route.ts";

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const gameCatalogueRouter = (deps: Deps) => {
  return createApiApp().route("/", listGamesRoute(deps));
};
