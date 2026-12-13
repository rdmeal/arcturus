# @arcturus/migrations

How a service's database is migrated with Graphile Migrate. For now, the settings every service's `gmrc.ts` shares.

## Exports

- **`migrationSettings(packageFolder: string): Settings`:** the Graphile Migrate settings every service shares, for a service's `gmrc.ts` to export. It loads `.env` then `.env.development` from `packageFolder` (the service's package folder, normally `import.meta.dirname`), and returns the shadow-only `schema.sql` dump and the blank migration's text. See [database migration](../../docs/patterns/database-migration.md).
