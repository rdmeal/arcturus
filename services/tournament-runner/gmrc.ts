// Graphile Migrate's configuration, loaded through `.gmrc.cjs` because Graphile
// Migrate can't load TypeScript itself.
import { migrationSettings } from "@arcturus/migrations";
import type { Settings } from "graphile-migrate";

export const settings = migrationSettings(import.meta.dirname) satisfies Settings;
