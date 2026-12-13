import { gameManifest } from "@arcturus/game-protocol";
import type { GameManifest } from "@arcturus/game-protocol";
import { sql } from "@arcturus/service-runtime";
import type { CommonQueryMethods } from "@arcturus/service-runtime";
import { z } from "zod";

const storedManifestRow = z.object({ gameId: z.string(), manifest: gameManifest });

export type StoredManifestRow = z.infer<typeof storedManifestRow>;

export const upsertGameManifests = async (
  connection: CommonQueryMethods,
  manifests: readonly { gameId: string; manifest: GameManifest }[],
  fetchedAt: Date,
): Promise<void> => {
  await connection.query(sql.typeAlias("void")`
    insert into game_manifests (game_id, manifest, fetched_at)
    select fetched."gameId", fetched.manifest, ${sql.timestamp(fetchedAt)}
    from jsonb_to_recordset(${sql.jsonb(manifests)}) as fetched ("gameId" text, manifest jsonb)
    on conflict (game_id) do update
    set manifest = excluded.manifest, fetched_at = excluded.fetched_at
    -- A slower request that fetched earlier must not replace a newer manifest.
    where game_manifests.fetched_at <= excluded.fetched_at
  `);
};

export const selectStoredManifests = (
  connection: CommonQueryMethods,
  gameIds: readonly string[],
): Promise<readonly StoredManifestRow[]> =>
  connection.any(sql.type(storedManifestRow)`
    select game_id as "gameId", manifest
    from game_manifests
    where game_id = any(${sql.array(gameIds, "text")})
  `);
