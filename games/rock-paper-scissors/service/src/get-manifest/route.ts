import { gameManifest, getManifestRouteConfig } from "@arcturus/game-protocol";
import { createApiApp } from "@arcturus/service-runtime";

import { manifest } from "./manifest.ts";

const ok = 200;

// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const getManifestRoute = () => {
  return createApiApp().openapi(getManifestRouteConfig, (c) =>
    c.json(gameManifest.parse(manifest), ok),
  );
};
