import { createServiceApp } from "@arcturus/service-runtime";
import type { WithProblemDetails } from "@arcturus/service-runtime";

import type { Config } from "./config.ts";

export interface Deps {
  config: Config;
}

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const createApp = (deps: Deps) => {
  return createServiceApp({
    apiPage: { ...deps.config.apiPage, title: "Rock-paper-scissors game service" },
  });
};

export type AppType = WithProblemDetails<ReturnType<typeof createApp>>;
