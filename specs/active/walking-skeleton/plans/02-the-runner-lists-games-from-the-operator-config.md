---
type: plan
---

# Plan 02: The tournament runner lists games from the operator config

Implements [ticket 02](../tickets/02-the-runner-lists-games-from-the-operator-config.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** the tournament runner's own HTTP API, in-process, with game services faked by MSW from the game protocol package's schemas and route values (the spec's Testing section). Reading the operator config is proven by unit tests of the pure `parseConfig`, plus one test of `loadConfig()` against the committed files.
- **ADRs:**
  - [0079: Write the operator config in JSONC](../../../../docs/adr/0079-write-the-operator-config-in-jsonc.md): `OPERATOR_CONFIG_PATH` names the file, `jsonc-parser` parses it, zod validates it, and secrets are named by environment variable, never written in the file.
  - [0069: Identify each game by an ID from the operator config](../../../../docs/adr/0069-identify-each-game-by-an-id-from-the-operator-config.md): a game's ID comes only from the config, so a game that is down is still listed under its ID.
  - [0031: Load configuration only in each service's config module](../../../../docs/adr/0031-load-configuration-only-in-each-services-config-module.md): only `config.ts` reads env files, `process.env` and the operator config file; `parseConfig` is pure; required settings have no schema defaults.
  - [0021: Structure services as vertical slices](../../../../docs/adr/0021-structure-services-as-vertical-slices.md): the runner has areas, so the query is `GET /game-catalogue/list-games`.
  - [0065: Version the game protocol by major version](../../../../docs/adr/0065-version-the-game-protocol-by-major-version.md) and [0082: Shape the game manifest for protocol major 1](../../../../docs/adr/0082-shape-the-game-manifest-for-protocol-major-1.md): the runner supports major `1`, read with `protocolMajor` before the full manifest is parsed.
  - [0073: Test protocol contracts with shared schemas and end-to-end tests](../../../../docs/adr/0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md): the fake game service and its factory use the protocol package's schemas.
  - [0020: Guard the dependency supply chain](../../../../docs/adr/0020-guard-the-dependency-supply-chain.md): `jsonc-parser` is a new runtime dependency.
  - [0013: Migrate databases with Graphile Migrate](../../../../docs/adr/0013-migrate-databases-with-graphile-migrate.md): the runner's first migration.
- **Patterns:**
  - [service-composition-root](../../../../docs/patterns/service-composition-root.md): the new service's `config.ts`, `main.ts` and `createApp(deps)`.
  - [database-migration](../../../../docs/patterns/database-migration.md): the runner's database, and its rule that the second service with a database moves the shared `gmrc.ts` configuration into one helper.
  - [vertical-slice](../../../../docs/patterns/vertical-slice.md): the `list-games` slice.
  - [service-api-test](../../../../docs/patterns/service-api-test.md) and [service-test-data](../../../../docs/patterns/service-test-data.md): the slice's tests and the manifest factory.
  - [service-endpoint-mock](../../../../docs/patterns/service-endpoint-mock.md): the game service client's handlers; this ticket establishes rules 10 and 11 (protocol endpoints).
  - [database-transaction](../../../../docs/patterns/database-transaction.md): storing a good manifest, never inside an outbound call.
  - [observability](../../../../docs/patterns/observability.md): logging why a game is unavailable.
- **Planning decisions:**
  - **The last good manifest is stored in Postgres**, in a `game_manifest` table (`game_id` primary key, `manifest jsonb`, `fetched_at`), because later tickets validate against "the game's stored manifest" and it must survive a restart. The runner has no job worker yet: `createServiceApp` takes one only when a service has jobs, and the first ticket that queues a job adds it. → [ADR 0001](../../../../services/tournament-runner/docs/adr/0001-store-each-games-last-good-manifest.md)
  - **The cache** is a fixed 30-second time-to-live, a constant in the slice rather than an operator config setting. It is kept per game ID and read through `deps.clock`. It caches failures too, so a game that is down isn't fetched on every list. Every game is fetched in parallel, each with a timeout of about 5 seconds. A failed fetch, an invalid manifest or an unsupported major never overwrites the stored manifest. The reason is logged at `warn` with `gameId` once per real fetch, never on a cache hit.
  - **The response** is `{ games: [{ id, name, description, available }] }`, in operator config order. `name` and `description` are the manifest's `LocalizedText` unchanged, so the frontend picks the language. An unavailable game takes them from its last stored manifest, or `null` if it has never fetched well.
  - **The operator config's shape:**

    ```jsonc
    {
      "games": [{ "id": "rock-paper-scissors", "privateUrl": "…", "publicBaseUrl": "…" }],
      "houseAgents": [
        { "id": "…", "name": "…", "url": "…", "game": "…", "playerSecretVariable": "…" },
      ],
      "defaultMatchSettings": {
        "decisionDeadlineSeconds": 30,
        "errorBudget": 3,
        "maximumMatchDurationSeconds": 3600,
      },
      "resultPollIntervalSeconds": 5,
    }
    ```

    The schema checks that game IDs are kebab-case and unique, that house agent IDs are unique, and that each house agent's `game` is a listed game. Each house agent's secret variable must be present and non-empty in the environment, and is resolved into `config.houseAgents[].playerSecret`; its format isn't checked until signing arrives. The poll interval is required. Each default match setting is optional (a positive integer), because they are one level in a chain of defaults.

  - **`parseConfig(env, operatorConfigText)`**, so `createServiceTest` stays unchanged: the runner's test setup passes `(env) => parseConfig(env, testOperatorConfig)`, with one test operator config listing two or three games at different hosts. `loadConfig()` reads the file, resolving a relative path against the package folder. Every failure is a `ConfigError`: a JSONC error names its line and column (worked out from `jsonc-parser`'s offset) and the error's name, and a validation error names the field path, such as `houseAgents[1].playerSecretVariable`.
  - **Startup failures are proven through `parseConfig`**, with no child-process test: `main.ts`'s `ConfigError` → fatal log → exit 1 path follows the composition-root pattern as the example service does.
  - **The game service client's outcome is tagged:** `getManifest(gameUrl)` returns `fetched | unsupported-major | invalid | unreachable`, so the slice decides availability and the log reason without catching errors.
  - **Service-endpoint-mock rule 4 is amended:** for an endpoint with no request body, such as `get-manifest`, the `respond` function receives the request URL, and the recorder records URLs, so a test can fail one game and not the others. The caching tests assert behaviour, not calls.
  - **The development operator config lists only rock-paper-scissors**, at `http://localhost:3100` for both URLs, with `houseAgents: []`. Ticket 07 adds the four house agents and their development secrets once the agents service exists.
  - **The runner takes port 3000**, as the ports table in `docs/develop/local-development.md` already allocates.

## Steps

- [x] **1. Share the Graphile Migrate configuration**
  - **Goal:** a prefactor with no change in behaviour: what every service's `gmrc.ts` shares comes from one helper, so the runner's `gmrc.ts` doesn't copy the example's. The build stays green.
  - **Files:**
    - `packages/workspace/src/migration-settings.ts` (new): `migrationSettings(packageFolder: string): Settings`, which loads `.env` then `.env.development` from the package folder with dotenv, as `gmrc.ts` does now, and returns the shared `afterAllMigrations` and `blankMigrationContent`. Keep the example's comments with the code they explain.
    - `packages/workspace/src/index.ts`: export it.
    - `packages/workspace/package.json`: add `dotenv` and `graphile-migrate` (types only) as the helper needs them; follow how the package already declares dependencies.
    - `services/example/gmrc.ts`: `export const settings = migrationSettings(import.meta.dirname)`, still `satisfies Settings`.
    - `packages/workspace/README.md`: document the new export.
    - `docs/patterns/database-migration.md`: rule 1 now says a new service's `gmrc.ts` calls the helper, and drops "the exemplar's `gmrc.ts` is the only copy so far".
  - **Read first:** [database-migration](../../../../docs/patterns/database-migration.md), `services/example/gmrc.ts`, `services/example/.gmrc.cjs`, `packages/workspace/README.md`.
  - **Tests:** none new; the helper is configuration. The check proves Graphile Migrate still loads it.
  - **Check:** `vp check packages/workspace services/example docs/patterns/database-migration.md`, then the developer runs `! vp run --filter @arcturus/example-service db:reset` with the stack up, and `schema.sql` is unchanged.

- [x] **2. Scaffold the tournament runner service**
  - **Goal:** `services/tournament-runner` starts on port 3000 against its own database and answers its health endpoints, with a config of environment settings only. The build stays green.
  - **Files:**
    - `infra/postgres/init/01-service-databases.sql`: a `tournament_runner` role, a `tournament_runner` database and a `tournament_runner_shadow` database, in the example's form.
    - `services/tournament-runner/package.json` (`@arcturus/tournament-runner`): scripts and dependencies as the example's, without anything for jobs.
    - `services/tournament-runner/tsconfig.json`, `gmrc.ts` (through `migrationSettings`), `.gmrc.cjs`, `migrations/current.sql` (blank).
    - `services/tournament-runner/.env.development`: `PORT=3000` (linking the ports table), the database URLs Graphile Migrate and the app need, log settings and `API_PAGE_ENABLED=true`. No secrets.
    - `src/config.ts`: `parseConfig(env)` and `loadConfig()` with `PORT`, `DATABASE_URL`, `logSettings` and `apiPageSettings`, as the example's.
    - `src/app.ts`: `createApp(deps)` from `createServiceApp({ db })` with no slices yet; `Deps` holds `config`, `db` and `clock`.
    - `src/main.ts`: as the example's, without the worker.
    - `src/test/test.ts`: the runner's `createServiceTest` with `database: "tournament_runner"`.
    - Any repo-level list of services that needs it (workspace globs, the `dev` script, CI); look where the example service is named.
  - **Read first:** [service-composition-root](../../../../docs/patterns/service-composition-root.md), [service-api-test](../../../../docs/patterns/service-api-test.md), `services/example/src/{config,main,app}.ts`, `services/example/src/test/test.ts`, `services/example/src/health.test.ts`, `services/example/package.json`, [the ports table](../../../../docs/develop/local-development.md#ports).
  - **Tests:** `src/health.test.ts`: "reports healthy" and "reports ready when its database is up", following the example's health tests.
  - **Check:** `vp check services/tournament-runner infra`, then the developer runs `! vp test services/tournament-runner` and, after re-running the init script, `! vp run --filter @arcturus/tournament-runner dev` to see it start.

- [x] **3. Move the migration settings into their own package**
  - **Goal:** a prefactor with no change in behaviour: `migrationSettings` moves from `@arcturus/workspace` to a new `@arcturus/migrations` package, because `workspace` holds facts about the workspace's layout and `service-runtime` holds only what runs inside a service. The build stays green.
  - **Files:**
    - `packages/migrations/` (new, `@arcturus/migrations`): `package.json` (with `dotenv`, and `graphile-migrate` for types only, at the versions `packages/workspace` has now), `tsconfig.json`, `src/index.ts` exporting `migrationSettings`, `src/migration-settings.ts` moved unchanged from `packages/workspace/src/`, and a `README.md` whose purpose is how a service's database is migrated.
    - `packages/workspace/`: drop the export, the file and the two dependencies; the README's opening line goes back to facts about the layout only.
    - `services/example/` and `services/tournament-runner/`: `gmrc.ts` imports from `@arcturus/migrations`; `package.json` swaps the `@arcturus/workspace` devDependency for `@arcturus/migrations`.
    - `pnpm-lock.yaml`: the importers to match.
    - `docs/patterns/database-migration.md`: rule 1 and the Exemplar name `@arcturus/migrations` and `packages/migrations/src/migration-settings.ts`.
    - `docs/develop/codebase.md`: only if it lists the packages in `packages/`.
  - **Read first:** `packages/workspace/README.md`, `packages/workspace/package.json`, `packages/workspace/tsconfig.json`, [Writing docs](../../../../docs/develop/writing-docs.md#package-readmes).
  - **Tests:** none new.
  - **Check:** `vp check packages/migrations packages/workspace services/example services/tournament-runner`, `vp fmt --check docs`, and `node -e 'console.log(JSON.stringify(require("./services/example/.gmrc.cjs")))'` unchanged from before the move; the developer runs `! vp install`.

- [x] **4. Load the operator config**
  - **Goal:** the runner reads, validates and resolves the operator config at startup, and fails with a message naming the position of a syntax error or the field of an invalid value. The build stays green.
  - **Files:**
    - `services/tournament-runner/package.json`: add `jsonc-parser`, through the checks of ADR 0020 (check its docs with context7 first).
    - `src/config.ts`: `parseConfig(env: Record<string, string | undefined>, operatorConfigText: string): Config`, adding `OPERATOR_CONFIG_PATH` to the env schema and an `operatorConfig` zod schema with the shape and cross-checks in the planning decisions. `Config` gains `games: readonly { id, privateUrl, publicBaseUrl }[]`, `houseAgents: readonly { id, name, url, game, playerSecret }[]`, `defaultMatchSettings: { decisionDeadlineSeconds?, errorBudget?, maximumMatchDurationSeconds? }` and `resultPollIntervalSeconds`, all frozen. Parse errors and validation failures are `ConfigError`s with the messages agreed. `loadConfig()` reads the file named by `OPERATOR_CONFIG_PATH`, resolved against the package folder when relative.
    - `services/tournament-runner/operator-config.development.jsonc` (new): rock-paper-scissors at `http://localhost:3100`, `houseAgents: []`, no default match settings, `resultPollIntervalSeconds: 2`, with a comment pointing at the README for the format.
    - `.env.development`: `OPERATOR_CONFIG_PATH=operator-config.development.jsonc`.
    - `src/test/test.ts`: a `testOperatorConfig` with games `alpha`, `beta` and `gamma` at distinct hosts, passed as `(env) => parseConfig(env, testOperatorConfig)`.
  - **Read first:** ADR [0079](../../../../docs/adr/0079-write-the-operator-config-in-jsonc.md), ADR [0031](../../../../docs/adr/0031-load-configuration-only-in-each-services-config-module.md), the `ConfigError` and `parseSettings` exports of `packages/service-runtime/src/settings.ts`.
  - **Tests:** `src/config.test.ts` (unit tests of a pure function, as ADR 0032 allows):
    - "resolves each house agent's player secret from its environment variable"
    - "names the line and column of a JSONC syntax error"
    - "names the field of an invalid value"
    - "rejects a duplicate game ID" and "rejects a duplicate house agent ID"
    - "rejects a house agent whose game isn't listed"
    - "rejects a house agent whose player secret variable is missing", and "… is empty"
    - "accepts comments and trailing commas"
    - "loads the committed development config" (calls `loadConfig()`)
  - **Check:** `vp check services/tournament-runner`, then the developer runs `! vp test services/tournament-runner/src/config.test.ts`.

- [x] **5. Fake game services with the protocol package**
  - **Goal:** the runner has a game service client whose manifest fetch is faked in every test from the game protocol package's schemas. The build stays green.
  - **Files:**
    - `src/clients/game-service/game-service.ts`: `createGameServiceClient()` with `getManifest(gameUrl: string): Promise<ManifestFetch>`, where `ManifestFetch` is `{ kind: "fetched"; manifest: GameManifest } | { kind: "unsupported-major"; major: number } | { kind: "invalid"; issues } | { kind: "unreachable"; error }`. It calls `getManifestRouteConfig`'s path with a timeout of about 5 seconds, reads the major with `protocolMajor` first, then parses with `gameManifest`. A non-2xx status is `unreachable`.
    - `src/clients/game-service/game-service.handlers.ts`: `getManifestHandler` (any host, answering a factory-built manifest), `gameServiceHandlers`, and `mockGetManifest(network, respond?)`, where `respond` receives the request URL.
    - `src/test/factories/game-manifest.ts`: a fishery factory for `GameManifest` that parses what it builds with `gameManifest`.
    - `src/app.ts` / `src/main.ts`: `Deps` gains `gameService`, built in `main.ts`; `src/test/test.ts` passes `gameServiceHandlers` and builds the client in `createDeps`.
    - `docs/patterns/service-endpoint-mock.md`: rule 4 amended for an endpoint with no request body (the function receives the request URL, and the recorder holds URLs); the Exemplar's protocol-endpoint line names these files.
  - **Read first:** [service-endpoint-mock](../../../../docs/patterns/service-endpoint-mock.md), [service-test-data](../../../../docs/patterns/service-test-data.md), the [pattern skill](../../../../.claude/skills/pattern/SKILL.md) for changing a pattern doc, `services/example/src/clients/inbox/inbox.ts` and `inbox.handlers.ts`, `packages/game-protocol/src/index.ts`.
  - **Establishes:** [service-endpoint-mock](../../../../docs/patterns/service-endpoint-mock.md) rules 10 and 11 (protocol endpoints).
  - **Tests:** none of its own: the client is tested through the API in step 6. The factory's own parse makes a drifting default fail every test.
  - **Check:** `vp check services/tournament-runner docs/patterns/service-endpoint-mock.md`, then the developer runs `! vp test services/tournament-runner`.

- [x] **6. List games with their availability**
  - **Goal:** `GET /game-catalogue/list-games` returns every game in the operator config with its ID, name, description and availability, stores each good manifest, caches fetches for 30 seconds and logs why a game is unavailable. The build stays green.
  - **Files:**
    - `migrations/current.sql`: an idempotent `game_manifest` table (`game_id text primary key`, `manifest jsonb not null`, `fetched_at timestamptz not null`). The developer commits it with `db:commit` as the last step before the PR, as the database-migration pattern says.
    - `src/game-catalogue/list-games/`: the slice's route, DTO schemas (`listGamesResponse`, with `name` and `description` as `localizedText` or `null`), handler and SQL. The handler fetches every game in parallel through the cache, upserts each `fetched` manifest in its own short transaction after the fetch, reads stored manifests for unavailable games, and logs each failure at `warn` with `gameId` and the reason.
    - The cache: `src/game-catalogue/list-games/manifest-cache.ts`, keyed by game ID with a 30-second time-to-live on `deps.clock`, created once by `listGamesRoute(deps)`, so it lives as long as the app. It moves to `src/game-catalogue/shared/` when a second slice needs it (vertical-slice rule 14).
    - `src/game-catalogue/router.ts` and `src/app.ts`: mount the area.
  - **Read first:** [vertical-slice](../../../../docs/patterns/vertical-slice.md), [service-api-test](../../../../docs/patterns/service-api-test.md), [database-transaction](../../../../docs/patterns/database-transaction.md), [database-migration](../../../../docs/patterns/database-migration.md), [observability](../../../../docs/patterns/observability.md), `services/example/src/inbox/list-received-messages/` as a query slice to copy, `packages/service-testing/src/capture-logs.ts`.
  - **Tests:** `src/game-catalogue/list-games/list-games.test.ts`:
    - "lists each game in the operator config with its name and description"
    - "lists a game whose manifest can't be fetched as unavailable, and logs why"
    - "lists a game whose manifest is invalid as unavailable, and logs why"
    - "lists a game that declares an unsupported protocol major as unavailable, and logs why"
    - "keeps the last good manifest when a later fetch fails" (lists, fails the game, advances the clock past the time-to-live, lists again: unavailable with the stored name)
    - "lists a game that has never been fetched well with no name or description"
    - "answers from the cache until its time-to-live passes"
  - **Check:** `vp check services/tournament-runner`, then the developer runs `! vp test services/tournament-runner`.

- [x] **7. Document the tournament runner**
  - **Goal:** contributors and operators can find the runner and write an operator config. The build stays green.
  - **Files:**
    - `docs/develop/codebase.md`: add the runner where services are listed.
    - `services/tournament-runner/README.md`: what the service is, the operator config's format and fields (its one home), `OPERATOR_CONFIG_PATH`, how to run and test it.
    - `docs/develop/local-development.md`: the status note at the top says the runner exists; the databases section's note about re-running the init script stays as is.
    - `docs/GLOSSARY.md`: check the **Operator config** entry still matches (it omits the poll interval); change it only if it's now wrong.
  - **Read first:** the writing-docs skill, [Writing docs](../../../../docs/develop/writing-docs.md#package-readmes), `services/example/README.md`.
  - **Tests:** none.
  - **Check:** `vp fmt --check docs services/tournament-runner/README.md`.

**8. Acceptance criteria**, checked at the test boundary:

- [x] A list-games query returns each game in the operator config with its ID, its name and description from the manifest, and whether it is available: proven by "lists each game in the operator config with its name and description" in `services/tournament-runner/src/game-catalogue/list-games/list-games.test.ts`
- [x] A game whose manifest can't be fetched, is invalid, or declares an unsupported major is listed as unavailable, and the reason is logged: proven by "lists a game whose manifest $case as unavailable" (one `test.for` over the three cases) and, for the log, "logs the error of a game that can't be reached, and the status of one that refuses" and "logs why a game's manifest can't be used" in `services/tournament-runner/src/game-catalogue/list-games/list-games.test.ts`
- [x] A good manifest is stored, so a later failed fetch still leaves the last good copy for later tickets to use: proven by "keeps the last good manifest when a later fetch fails" in `services/tournament-runner/src/game-catalogue/list-games/list-games.test.ts`
- [x] The runner fails to start with a message naming the position of a JSONC syntax error, or the field of an invalid value: proven by "names the line and column of a JSONC syntax error" and "names the field of an invalid value" in `services/tournament-runner/src/config.test.ts`
- [x] A house agent whose player secret variable is missing from the environment stops the runner from starting: proven by "rejects a house agent whose player secret variable is missing" in `services/tournament-runner/src/config.test.ts`
- [x] The runner starts straight after a clone with the committed development config: proven by "loads the committed development config" in `services/tournament-runner/src/config.test.ts`, and by the developer starting it with `vp run --filter @arcturus/tournament-runner dev` once it reads the operator config

## Notes

- 2026-12-13: Step 1 also adds `@arcturus/workspace` as a devDependency of the example service, which its `gmrc.ts` now imports; the runner in step 2 needs the same. The lockfile was edited by hand because `vp install` can't run in the sandbox: the developer's `vp install` confirms it.
- 2026-12-13: Step 3 added, and later steps renumbered: the developer decided `migrationSettings` doesn't belong in `@arcturus/workspace` (facts about the layout) or `@arcturus/service-runtime` (only what runs inside a service, kept from growing into a god package), so it moves to a new `@arcturus/migrations`.
- 2026-12-13: Step 2's `.env.development` was written by the developer (the sandbox can't write env files), and already sets `OPERATOR_CONFIG_PATH=operator-config.development.jsonc` for step 4. Any later change to it goes to the developer as a command to run.
- 2026-12-13: Step 4 rejects unknown keys in the operator config (`z.strictObject`), so a misspelt optional field such as `defaultMatchSetting` fails at startup instead of being ignored. Its test data uses fishery factories typed from `config.ts`'s exported `OperatorConfigFile`, `OperatorConfigGame` and `OperatorConfigHouseAgent` input types, so `fishery` became a devDependency here rather than in step 5. The test setup's operator config lists `alpha`, `beta` and `gamma` at `http://<id>.test`, for step 6's fakes.
- 2026-12-13: Step 5's `ManifestFetch` carries a `reason: string` for `invalid` and `unreachable` (zod's prettified error, or the status or network error), not `issues` and `error`: step 6 only logs the reason, so a string is all it needs. A non-2xx answer counts as `unreachable`, and a body that isn't JSON as `invalid`. `supportedProtocolMajor` is exported from the client.
- 2026-12-13: Step 6's area is `game-catalogue`, not `games`: vertical-slice rule 1 names areas after capabilities, never entities, and the developer chose a catalogue area over `tournament-setup` because listing games needn't be tied to setting up a tournament. The cache starts in the slice folder (rule 14).
- 2026-12-13: Step 6 committed its migration (`000001-create-the-game-manifests-table.sql`, table `game_manifests`, plural like the example's tables) within the step, not as the last step before the PR (database-migration rule 14), because the test template is built only from committed migrations. It is the runner's first migration, so nothing on `main` can take its number. The cache is created by `listGamesRoute(deps)` rather than in `main.ts`, so each test's app has its own. Good manifests are written after every fetch, in one statement and one transaction. Logging that a game is unavailable has its own test, as service-api-test rule 19 asks, apart from the availability tests.
- 2026-12-13: Possible pattern: write several rows in one statement with `jsonb_to_recordset` and `sql.jsonb`, as Slonik's README recommends over `unnest`; shown in `services/tournament-runner/src/game-catalogue/list-games/queries.ts`, `upsertGameManifests`. → [vertical-slice](../../../../docs/patterns/vertical-slice.md) rule 13
- 2026-12-13: After review R1.1: an unreachable game's outcome carries the error itself and is logged as `err`, so its cause (such as ECONNREFUSED) is kept, and a non-2xx answer is its own `rejected` outcome, logged with its status. This replaces step 5's `reason` strings for both; `invalid` and `unsupported-major` still log a `reason`. The log test became two: one for errors and statuses, one for reasons.
- 2026-12-13: After review R1.5: the manifest cache is a dependency on `Deps`, built in `main.ts` and in the test setup's `createDeps` (so each test still has its own), not created by `listGamesRoute`; the handler takes it through `Pick<Deps, …>` as vertical-slice rule 12 asks.
