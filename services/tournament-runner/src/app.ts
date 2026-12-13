import { createServiceApp } from "@arcturus/service-runtime";
import type { Clock, Database, WithProblemDetails } from "@arcturus/service-runtime";

import type { Config } from "./config.ts";

export interface Deps {
  config: Config;
  db: Database;
  clock: Clock;
}

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const createApp = (deps: Deps) => {
  return createServiceApp({
    db: deps.db,
    apiPage: { ...deps.config.apiPage, title: "Tournament runner" },
  });
};

export type AppType = WithProblemDetails<ReturnType<typeof createApp>>;
