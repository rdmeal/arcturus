import { getManifestRouteConfig } from "./get-manifest.ts";

/** Every route of the game protocol, which its OpenAPI document lists. */
export const gameProtocolRoutes = [getManifestRouteConfig] as const;
