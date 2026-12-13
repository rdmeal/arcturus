# @arcturus/workspace

Facts about the workspace's layout, for repository tools and test infrastructure: which packages are services, and which of them manage a database. It also holds the Graphile Migrate settings those services share.

## Exports

- **`findMigrationPackages(root: string): Promise<string[]>`:** the service packages (in `services/` and `games/*/service`), relative to `root` and sorted, that manage a database with Graphile Migrate. A package counts when it has a Graphile Migrate configuration file: `.gmrc`, `.gmrc.js` or `.gmrc.cjs`. How migrations are written is in [database migration](../../docs/patterns/database-migration.md).
- **`migrationSettings(packageFolder: string): Settings`:** the Graphile Migrate settings every service shares, for a service's `gmrc.ts` to export. It loads `.env` then `.env.development` from `packageFolder` (the service's package folder, normally `import.meta.dirname`), and returns the shadow-only `schema.sql` dump and the blank migration's text. See [database migration](../../docs/patterns/database-migration.md).

## Testing

From the repository root, after `vp install`, `vp test packages/workspace` runs the tests.
