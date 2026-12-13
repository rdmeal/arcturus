---
type: guide
---

# Linting

How lint works in this repository, and how to silence it when you must. Code is linted by [Oxlint](https://oxc.rs/docs/guide/usage/linter), run by `vp check` with the format and type checks (see [Commands](./commands.md)). Migrations are linted separately: see [SQL migrations](#sql-migrations). It runs in CI and in your editor, not in the pre-commit hook, which only formats (see [Run only formatters in git hooks](../adr/0052-run-only-formatters-in-git-hooks.md)). Warnings fail it, like errors.

## Where it's configured

- **`vite.config.ts`**, in its `lint` block: the categories, the plugins, the rules, and `overrides` for test-only files and the [exceptions](#the-rule-set). Test-only files are the ones [Service API tests](../patterns/service-api-test.md) rule 2 lists: `*.test.ts`, anything under a `test/` folder, `*.handlers.ts`, `packages/service-testing` and `packages/test-database`.
- **`tools/lint-rules`** (`@arcturus/lint-rules`): the repository's own rules, as an Oxlint JS plugin named `arcturus`. Each rule has unit tests next to it. Look for an established plugin before writing a rule here: see [Prefer established lint plugins, and write a local rule only when none fits](../adr/0046-prefer-established-lint-plugins-over-local-rules.md).

## The rule set

Lint is strict, in code and tests alike: see [Lint strictly with Oxlint's categories, relaxing tests only where a rule doesn't fit](../adr/0056-lint-strictly-relaxing-tests-only-where-a-rule-doesnt-fit.md).

- **Categories:** Oxlint's `correctness`, `suspicious`, `pedantic` and `perf` are on, as errors. `style`, `restriction` and `nursery` are off as categories, because their rules contradict each other or aren't stable.
- **Plugins:** `unicorn`, `typescript`, `oxc`, `vitest`, `import`, `node` and `promise`.
- **Named picks:** rules from `style` and `restriction` that we want, such as `no-explicit-any`, `no-console`, `no-magic-numbers` and `func-style`, are turned on one by one.
- **Rules turned off:** a rule inside a chosen category that fights our code is turned off by name.

`vite.config.ts` is the list: every pick and every rule turned off has its one-line reason next to it there. To change one, edit its line and its reason.

Exceptions are few:

- **Test-only files** turn off `no-magic-numbers`, because a test's numbers are its data.
- **Test files** (`*.test.ts`) also turn off `max-lines`, because a test file grows with its subject's behaviour and the subject's own size is linted. Other test-only code, such as the harness, keeps it. A test file mirrors its subject and splits only when the subject does (see [Service API tests](../patterns/service-api-test.md) rule 1 and [Child-process tests](../patterns/child-process-test.md) rule 9).
- **`tools/`** turns off `no-console`, because its scripts write to the terminal.
- **`vite.config.ts` and the lint plugin's entry point** may use a default export, because their tools read it.
- **Everything else is a disable comment** with its reason (see below). The common one: a Hono route builder (`health`, `createApp`, each `<slice>Route` and area router) disables `typescript/explicit-module-boundary-types`, because a Hono app's type is its routes, inferred so the RPC client follows them.

Imports are sorted by the formatter, not by lint, so `vp fmt` fixes their order. The TypeScript compiler options are strict too: see [Turn on the strictest TypeScript compiler options](../adr/0048-turn-on-the-strictest-typescript-compiler-options.md).

## Disable comments

Every disable comment says why the rule doesn't apply, after `--`:

```ts
// oxlint-disable-next-line no-restricted-imports -- the API can't put a match mid-round
import { insertMatchState } from "./test/direct-db.ts";
```

- A disable or enable comment without a reason fails `arcturus/disable-needs-reason`. This applies to every `oxlint-` and `eslint-` form: `disable`, `enable`, `-line` and `-next-line`.
- A disable comment that no longer suppresses anything fails too, so remove it when the code it covered changes.
- Disable the one rule that fires, on the one line it fires on, rather than a whole file or every rule.

## Guard rails

These rules enforce the testing and error-handling patterns. Their error messages name the pattern rule behind them, except `vitest/no-hooks`, whose message Oxlint fixes.

| Rule                            | Files           | What it stops                                                                                                                                                                    | Why                                                                                                                                                     |
| ------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `no-restricted-imports`         | production code | importing test-only code, `@arcturus/service-testing`, `@arcturus/test-database`, `msw`, `fishery` or `@testcontainers/*`                                                        | [Service API tests](../patterns/service-api-test.md) rule 3                                                                                             |
| `no-restricted-imports`         | test-only files | importing a service's `direct-db` module, or `@arcturus/service-testing/direct-db` outside a service's `src/test/direct-db.ts`, without a disable comment and its reason         | [Service API tests](../patterns/service-api-test.md) rule 13                                                                                            |
| `no-restricted-imports`         | production code | importing `Hono` from `hono` or its `tiny`, `quick` and `hono-base` entry points (type imports are allowed), because a plain Hono app drops its routes from the OpenAPI document | [Vertical slices](../patterns/vertical-slice.md) rule 8                                                                                                 |
| `no-restricted-imports`         | production code | importing `@hono/zod-openapi` outside `createApiApp` and protocol packages, because `createApiApp` builds its apps and routes with the validation hook                           | [ADR 0071](../adr/0071-generate-openapi-documents-with-hono-zod-openapi.md); the exception: [Protocol packages](../patterns/protocol-package.md) rule 2 |
| `vitest/no-hooks`               | test-only files | `beforeAll`, `beforeEach`, `afterEach` and `afterAll`                                                                                                                            | [Service API tests](../patterns/service-api-test.md) rule 6                                                                                             |
| `vitest/no-restricted-matchers` | test-only files | snapshot matchers                                                                                                                                                                | [Service API tests](../patterns/service-api-test.md) rule 12                                                                                            |
| `arcturus/disable-needs-reason` | all             | a disable comment without a reason                                                                                                                                               | [Disable comments](#disable-comments)                                                                                                                   |

`vitest/no-standalone-expect` is set to treat `test` and `test.for` as test blocks, because service tests use the `test` that their `src/test/test.ts` builds with `test.extend`. Without that setting, every `expect` in a service test is reported. `test.each` is left out on purpose, because it passes no fixtures (see [Service API tests](../patterns/service-api-test.md) rule 22).

## SQL migrations

Migrations are linted and formatted by [Postgres Language Server](https://pg-language-server.com/) (see [Lint and format migrations with Postgres Language Server](../adr/0051-lint-and-format-migrations-with-postgres-language-server.md)). `vp run lint:sql` runs its lint and its format check, and `vp run fmt:sql` formats (see [Commands](./commands.md)). Neither connects to a database, so statements aren't type-checked against a schema: the tests already run every committed migration against Postgres.

- **Where it's configured:** `postgres-language-server.jsonc` at the repository root. It reads only `services/*/migrations/`, so each `schema.sql` and the test harness's fixture migrations are never checked.
- **The rule set:** the tool's recommended rules. `preferRobustStmts` is an error, because it enforces the idempotent `current.sql` that the [Database migrations](../patterns/database-migration.md) pattern needs. `lockTimeoutWarning` and `requireStatementTimeout` are off, because Graphile Migrate runs migrations before the service starts, so nothing waits on their locks. The config gives each reason next to its rule.
- **Warnings fail it, like errors.** Where a rule doesn't apply, suppress it on the statements it fires on, with a reason after a colon: `-- pgls-ignore banDropTable: <reason>` above one statement, or `-- pgls-ignore-start <rule>: <reason>` and `-- pgls-ignore-end <rule>` around several. Name each rule: group names such as `lint/safety` aren't accepted. The usual case is a migration's undo section (see the [Database migrations](../patterns/database-migration.md) pattern).
- **Which files:** every service's `current.sql`, and the committed migrations that differ from `origin/main`. A migration already on `main` is never checked, because it can never change: a rule added later can't fail it. Locally, a committed migration only counts as differing once it's in a Git commit.
- **Formatting:** lowercase keywords, types and constants, a 2-space indent, and the code formatter's line width of 100. `db:commit` formats `current.sql` before Graphile Migrate commits it, and the pre-commit hook formats a staged `current.sql`. Nothing formats a committed migration: that would break its hash.
- **In CI:** the SQL job runs `vp run lint:sql` behind the quality gate. It checks out the full Git history, to find where the branch left `main`.
- **Not linted:** SQL inside TypeScript, in Slonik's `sql` templates. The tests run those queries.
