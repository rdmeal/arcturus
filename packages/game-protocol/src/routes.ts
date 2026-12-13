import { getManifestRoute } from "./get-manifest.ts";

/** Every route of the game protocol, which its OpenAPI document lists. */
export const gameProtocolRoutes = [getManifestRoute] as const;
