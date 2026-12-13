import type { ManifestFetch } from "../../clients/game-service/game-service.ts";

// Short, so a game that comes back up is listed as available soon after.
export const cacheTimeToLiveMs = 30_000;

/** The last fetch of each game's manifest, good or not, for as long as it is fresh. */
export interface ManifestCache {
  readonly get: (gameId: string, now: Date) => ManifestFetch | undefined;
  readonly set: (gameId: string, fetch: ManifestFetch, now: Date) => void;
}

export const createManifestCache = (): ManifestCache => {
  const entries = new Map<string, { fetch: ManifestFetch; fetchedAt: Date }>();
  return Object.freeze({
    get: (gameId: string, now: Date) => {
      const entry = entries.get(gameId);
      return entry !== undefined && now.getTime() - entry.fetchedAt.getTime() < cacheTimeToLiveMs
        ? entry.fetch
        : undefined;
    },
    set: (gameId: string, fetch: ManifestFetch, now: Date) => {
      entries.set(gameId, { fetch, fetchedAt: now });
    },
  });
};
