--! Previous: -
--! Hash: sha1:295f9627d2953ce84136de3f611d7192d6133d5a
--! Message: Create the game manifests table

-- Write the migration here, following docs/patterns/database-migration.md.

-- Undo
-- pgls-ignore-start banDropTable: drops only the table this migration creates
drop table if exists game_manifests cascade;
-- pgls-ignore-end banDropTable

-- The last good manifest of each game, so a game that is down still has one.
-- Keyed by the game's ID from the operator config, which the manifest doesn't
-- carry (docs/adr/0069-identify-each-game-by-an-id-from-the-operator-config.md).
create table if not exists game_manifests (
  game_id text primary key,
  manifest jsonb not null,
  fetched_at timestamptz not null
);
