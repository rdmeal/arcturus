---
type: plan
---

# Plan 01: Group service-runtime's source by capability

Implements [ticket 01](../tickets/01-group-service-runtime-source-by-capability.md). The feature has no spec.

## Context

- **Test boundary:** the existing tests of `@arcturus/service-runtime`, `@arcturus/service-testing`, `@arcturus/test-database` and the example service (`services/example`), plus `vp check`. No behaviour changes, so no test changes except import paths.
- **ADRs:**
  - [0041: Start OpenTelemetry from service-runtime with Node's --import](../../../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md): the `./telemetry` export keeps its name and only its target moves. The telemetry entry point must not gain an import of anything an instrumentation patches, such as pino.
  - [0050: Keep the tests' Postgres in its own package](../../../../docs/adr/0050-keep-the-tests-postgres-in-its-own-package.md): service-testing and test-database stay separate packages. Only the fixture's file is renamed.
- **Patterns:** none governs this code. The exemplar lists of six patterns name moved files and are updated in step 1.
- **Planning decisions:**
  - The whole move is one step. It's a mechanical `git mv` plus path fixes, and keeping every path reference in the same commit means no doc ever points at a missing file.
  - ADRs 0056 and 0057 keep their old paths, because an ADR records what was true when it was decided. `specs/archive/` is left alone too.
  - The `--import` entry point is proven by a smoke run, `node --import @arcturus/service-runtime/telemetry -e ''` from `services/example`, because no test loads it. The developer then runs the example service's `dev` once.
  - Claude runs `vp check --no-fmt` (or `vp check <paths>`). Tests need Docker, so the developer runs them, with the `! vp test …` commands given in each step's Check.

## Steps

- [x] **1. Move service-runtime's source and tests into folders by capability**
  - **Goal:** `packages/service-runtime/src` follows the ticket's layout, every reference to a moved file points at its new path, and the exports and behaviour are unchanged. The build stays green.
  - **Files:** Move each file with `git mv`, keeping its name. No folder gets an `index.ts`.
    - Root (unmoved): `index.ts`, `server.ts`, `server.test.ts`, `settings.ts`, `settings.test.ts`, `clock.ts`
    - `src/app/`: `service-app.ts`, `service-app.test.ts`, `request-logging.ts`, `health.ts`
    - `src/errors/`: `domain-error.ts`, `problem-details.ts`, `problem-details.test.ts`, `validate-request.ts`
    - `src/database/`: `database.ts`, `database.test.ts`, `sql.ts`
    - `src/jobs/`: `jobs.ts`, `jobs.test.ts`, `job-trace.ts`, `job-tracing.test.ts`, `released-jobs.ts`, `worker.ts`, `worker.test.ts`
    - `src/observability/`: `context.ts`, `context.test.ts`, `log.ts`, `log.test.ts`, `serialize-error.ts`, `serialize-error.test.ts`, `spans.ts`, `tracing.test.ts`
    - `src/telemetry/`: `telemetry.ts`, `instrumentations.ts`, `metric-readers.ts`, `metric-readers.test.ts`, `telemetry-shutdown.ts`, `telemetry-shutdown.test.ts`

    Then fix every path:
    - **Relative imports** in every moved file, in `src/index.ts` and in `src/server.ts`. Use direct file paths, never a folder.
    - **Moved tests:** their imports of `../test/…` become `../../test/…`. So does any fixture path a test resolves with `new URL(…, import.meta.url)`.
    - **Test helpers:** `test/capture-log.ts` imports `../src/observability/log.ts`, and `test/span-recorder.ts` imports `../src/telemetry/instrumentations.ts`. `test/fixtures/server.ts` and `test/fixtures/service.ts` import `../../src/telemetry/telemetry-shutdown.ts`. Imports of `src/index.ts` are unchanged.
    - **`packages/service-runtime/package.json`:** `"./telemetry"` points at `./src/telemetry/telemetry.ts`, and `"."` is unchanged.
    - **`vite.config.ts`, near line 202:** the override's `files` becomes `packages/service-runtime/src/errors/validate-request.ts`.
    - **Pattern exemplars:**
      - `docs/patterns/background-job.md`: `worker.ts`, `jobs.ts` and `job-trace.ts` move into `jobs/`.
      - `docs/patterns/child-process-test.md`: `server.test.ts` stays at the root, so check its paths are still right.
      - `docs/patterns/database-transaction.md`: `database.ts` moves into `database/`.
      - `docs/patterns/error-handling.md`: `problem-details.ts` moves into `errors/`.
      - `docs/patterns/observability.md`: `context.ts` and `spans.ts` move into `observability/`, `request-logging.ts` into `app/`, and so does any other file the section names.
      - `docs/patterns/service-composition-root.md`: `telemetry.ts` moves into `telemetry/`, and `server.ts` stays at the root.
    - **`specs/ideas/start-opentelemetry-with-module-register-hooks.md`:** the telemetry entry point's path.
    - Last, run `git grep -n 'service-runtime/src/'` outside `docs/adr/` and `specs/archive/`. Every hit should name an existing file.

  - **Read first:** the ticket's "What to build". Load the `writing-docs` skill before editing the patterns and the idea. [ADR 0041](../../../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md) Decision: `telemetry/telemetry.ts` must import only `telemetry/` siblings and OTel packages, never `observability/log.ts` or pino.
  - **Tests:** existing tests only, with nothing changed but import paths.
  - **Check:**
    - Claude runs `vp check --no-fmt`.
    - Claude runs `node --import @arcturus/service-runtime/telemetry -e ''` from `services/example`. It should exit 0 with no module-resolution error.
    - The developer runs `! vp test packages/service-runtime services/example`.

- [x] **2. Rename service-testing's db fixture file to `db-fixture.ts`**
  - **Goal:** the `db` fixture's file no longer shares a name with `@arcturus/test-database`, and `TestDatabase` is still exported under that name. The build stays green.
  - **Files:**
    - `git mv packages/service-testing/src/test-database.ts packages/service-testing/src/db-fixture.ts`
    - Update the imports in `src/create-service-test.ts`, `src/direct-db.ts` and `src/index.ts`. `export type { TestDatabase }` stays in `index.ts`.
    - Fix anything else `git grep -n 'test-database.ts'` finds in `packages/service-testing` or the docs. Leave `docs/adr/` and `specs/archive/` alone.
  - **Read first:** none
  - **Tests:** existing tests only.
  - **Check:**
    - Claude runs `vp check --no-fmt`.
    - The developer runs `! vp test packages/service-testing packages/test-database services/example`.

- [x] **3. Add "Inside a package" to the codebase guide**
  - **Goal:** `docs/develop/codebase.md` has a short "Inside a package" section next to "Inside a service". It says three things:
    - A package's public API is only what its `package.json` exports name.
    - Once a package's `src/` has more than a handful of files, they're grouped in folders by capability.
    - Packages have no barrel files inside them, because barrels invite import cycles and hide where a symbol is defined.
  - **Files:** `docs/develop/codebase.md`
  - **Read first:** the `writing-docs` skill, and `docs/develop/codebase.md`.
  - **Tests:** none
  - **Check:** Claude runs `vp check docs/develop/codebase.md`.

- [x] **4. Group the service runtime's README exports by capability**
  - **Goal:** under `## Exports` in `packages/service-runtime/README.md`, each export's `###` section sits under a heading for its folder, in the folders' order. Only headings and order change, not the wording.
  - **Files:** `packages/service-runtime/README.md`. Group the existing sections like this, nesting them a level deeper if the headings need it:
    - **Server, settings and clock (root):** `startServer`; `parseSettings`, `logSettings` and `ConfigError`; `Clock` and `systemClock`
    - **App:** `createServiceApp`
    - **Errors:** `DomainError` and its categories; `validateRequest`; `ProblemDetails`, `ProblemIssue` and `WithProblemDetails`
    - **Database:** `createDatabase` and `Database`; `sql` and the connection types
    - **Jobs:** `defineTask`; `addJob`; `createTaskList`; `startWorker`; `openWorkerPool`
    - **Observability:** `log` and `configureLog`; `annotate`; `withSpan`
    - **Telemetry:** `@arcturus/service-runtime/telemetry`
  - **Read first:** the `writing-docs` skill.
  - **Tests:** none
  - **Check:** Claude runs `vp check packages/service-runtime/README.md`, then diffs the README with whitespace ignored. Apart from the moved blocks, only headings should differ.

**5. Acceptance criteria**, checked at the test boundary:

- [x] The service runtime's source and tests are in the layout above, with every file keeping its name, and no folder has a barrel file: proven by `git ls-files packages/service-runtime/src` matching step 1's list, with no `index.ts` below `src/`.
- [x] The package's exports are exactly what they were. Its main entry point exports the same names, and the `--import` telemetry entry point still starts OpenTelemetry for a service, as shown by the example service's `dev` and `start` scripts working unchanged: proven by `src/index.ts`'s export list unchanged in `git diff main`, the `node --import` smoke run, and the developer running `services/example`'s `dev` script once.
- [x] Every test in the service runtime, the test harness, the test database package and the example service passes, with no test changed except for its import paths: proven by the developer running `! vp test packages/service-runtime packages/service-testing packages/test-database services/example`, and by `git diff main -- '*.test.ts'` showing only import lines.
- [x] `vp check` passes: proven by the developer running `vp check`.
- [x] The test harness's `db` fixture lives in a file named `db-fixture`, and `TestDatabase` is still exported under that name: proven by `packages/service-testing/src/db-fixture.ts` and `src/index.ts`.
- [x] Every doc, lint setting and idea that names a moved or renamed file points at its new path: the patterns' exemplar lists, the child process test pattern, the lint configuration and the idea about OpenTelemetry's module hooks: proven by `git grep` for `service-runtime/src/` and `test-database.ts` outside `docs/adr/` and `specs/archive/`, where every hit names an existing file.
- [x] The codebase guide has the "Inside a package" paragraph, and the service runtime's README groups its exports by the same capabilities as the folders: proven by steps 3 and 4.

## Notes

- 2026-12-09: `index.ts` re-exports in a new order, because the formatter sorts them by path once the paths change. The exported names are unchanged.
- 2026-12-09: After review R1.1: ADR 0057's pointer to its code now names `src/jobs/job-trace.ts`. The plan had left every ADR alone.
- 2026-12-09: Follow-up: decide whether to group service-testing and test-database by capability, now that the codebase guide asks for it "once a package's `src/` has more than a handful of files" (idea) → [idea](../../../ideas/group-test-packages-by-capability.md)
