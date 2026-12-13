import { log } from "@arcturus/service-runtime";

import type { Deps } from "../../app.ts";
import { supportedProtocolMajor } from "../../clients/game-service/game-service.ts";
import type { ManifestFetch } from "../../clients/game-service/game-service.ts";
import type { ManifestCache } from "./manifest-cache.ts";
import { selectStoredManifests, upsertGameManifests } from "./queries.ts";
import type { ListGamesOutput } from "./schemas.ts";

// The error itself, not its message: a failed fetch's message says only "fetch failed", and
// the logger keeps its cause, such as ECONNREFUSED (observability rule 13).
const logUnavailable = (
  gameId: string,
  fetch: Exclude<ManifestFetch, { kind: "fetched" }>,
): void => {
  switch (fetch.kind) {
    case "unreachable":
      log.warn({ gameId, err: fetch.error }, "game unavailable");
      return;
    case "rejected":
      log.warn({ gameId, status: fetch.status }, "game unavailable");
      return;
    case "invalid":
      log.warn({ gameId, reason: fetch.reason }, "game unavailable");
      return;
    case "unsupported-major":
      log.warn(
        {
          gameId,
          reason: `The game declares protocol major ${fetch.major}, and the runner supports only ${supportedProtocolMajor}.`,
        },
        "game unavailable",
      );
  }
};

export const listGames = async (
  deps: Pick<Deps, "config" | "db" | "clock" | "gameService"> & { manifestCache: ManifestCache },
): Promise<ListGamesOutput> => {
  const now = deps.clock.now();
  const results = await Promise.all(
    deps.config.games.map(async (game) => {
      const cached = deps.manifestCache.get(game.id, now);
      if (cached !== undefined) {
        return { game, fetch: cached, fresh: false };
      }
      const fetch = await deps.gameService.getManifest(game.privateUrl);
      deps.manifestCache.set(game.id, fetch, now);
      return { game, fetch, fresh: true };
    }),
  );

  for (const { game, fetch, fresh } of results) {
    if (fresh && fetch.kind !== "fetched") {
      logUnavailable(game.id, fetch);
    }
  }
  const good = results.flatMap(({ game, fetch, fresh }) =>
    fresh && fetch.kind === "fetched" ? [{ gameId: game.id, manifest: fetch.manifest }] : [],
  );
  if (good.length > 0) {
    await deps.db.transaction((connection) => upsertGameManifests(connection, good, now));
  }

  const stored = await deps.db.read((connection) =>
    selectStoredManifests(
      connection,
      deps.config.games.map(({ id }) => id),
    ),
  );
  const storedById = new Map(stored.map((row) => [row.gameId, row.manifest]));
  return {
    games: results.map(({ game, fetch }) => {
      const manifest = fetch.kind === "fetched" ? fetch.manifest : storedById.get(game.id);
      return {
        id: game.id,
        name: manifest?.name ?? null,
        description: manifest?.description ?? null,
        available: fetch.kind === "fetched",
      };
    }),
  };
};
