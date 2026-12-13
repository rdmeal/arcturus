---
type: plan
---

# Plan 01: A game service serves its manifest through the game protocol package

Implements [ticket 01](../tickets/01-a-game-service-serves-its-manifest.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** the game service's own HTTP API, in-process (the spec's Testing section). The manifest schema's option-type rules are unit-tested in the game protocol package.
- **ADRs:**
  - [0064: Write the protocols in zod and publish the generated OpenAPI document](../../../../docs/adr/0064-write-the-protocols-in-zod-and-publish-generated-openapi.md): one package for the game protocol, the OpenAPI document generated, committed and checked for staleness in CI.
  - [0071: Generate OpenAPI documents with `@hono/zod-openapi`](../../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md): the route is a `createRoute` value, and the service registers it with `app.openapi`.
  - [0065: Version the game protocol by major version](../../../../docs/adr/0065-version-the-game-protocol-by-major-version.md): the manifest declares `protocolVersion: 1`. Every field written here is fixed for major 1, apart from additive changes.
  - [0066: Give protocol endpoints the services' task-based paths](../../../../docs/adr/0066-give-protocol-endpoints-task-based-paths.md) and [0067: Let a service with one capability leave out areas](../../../../docs/adr/0067-let-a-service-with-one-capability-leave-out-areas.md): `GET /get-manifest`, in a flat service (`src/get-manifest/`).
  - [0081: Give each core game a contract package its service and agents share](../../../../docs/adr/0081-give-each-core-game-a-shared-contract-package.md): `games/rock-paper-scissors/contract`, imported only by the game's own service and agents.
  - [0082: Shape the game manifest for protocol major 1](../../../../docs/adr/0082-shape-the-game-manifest-for-protocol-major-1.md): every field of the manifest, `protocolMajor`, and no replay page yet.
  - [0083: Define game options as an ordered list of typed definitions with required defaults](../../../../docs/adr/0083-define-game-options-as-ordered-typed-definitions.md): the four option types, their fields and defaults, and unique keys.
  - [0073: Test protocol contracts with shared schemas and end-to-end tests](../../../../docs/adr/0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md): tests parse the manifest with the protocol package's schema, never a copy.
- **Patterns:** [protocol-package](../../../../docs/patterns/protocol-package.md) (established by step 2), [vertical-slice](../../../../docs/patterns/vertical-slice.md) (flat form, step 5), [service-composition-root](../../../../docs/patterns/service-composition-root.md) (step 4), [service-api-test](../../../../docs/patterns/service-api-test.md) (steps 4 and 5).
- **Planning decisions:**
  - **The manifest's shape and its option definitions** are recorded in ADRs 0082 and 0083 (above). Implementation details: `protocolMajor` is `z.looseObject({ protocolVersion: z.int().positive() })`, and the default and unique-key checks are zod refinements.
  - **The protocol package imports `@hono/zod-openapi` directly**, through a lint override for protocol packages, and never depends on `@arcturus/service-runtime`. The ban exists so that apps get the validation hook, and a protocol package builds no app.
  - **The staleness check is a test in the package**, run by `vp test` in the quality gate. It compares parsed JSON, because `vp fmt` reformats the committed file.
  - **A pattern now, not later:** the player protocol will be the second protocol package, so its rules are written now as [protocol-package](../../../../docs/patterns/protocol-package.md).
  - **The game service has no database or worker yet.** It gets them with the start-match ticket. Its port is 3100, the first in the game services' range.
  - **The contract package holds only the option keys for now.** The decision, state, history and action come with the tickets that use them.

## Steps

- [x] **1. Add contract packages to the workspace**
  - **Goal:** `games/*/contract` packages are workspace packages that format, lint and test like every other. No package exists there yet, so the build stays green.
  - **Files:**
    - `pnpm-workspace.yaml`: add `games/*/contract`.
    - `vite.config.ts`: add `games/*/contract` to `workspaceGlobs`, whose comment says it mirrors `pnpm-workspace.yaml`.
    - `docs/develop/codebase.md`: check its Layout table. It already lists `games/<game>/contract`, so change it only if it says otherwise.
  - **Read first:** none.
  - **Tests:** none; configuration only.
  - **Check:** `vp check --no-fmt`

- [x] **2. Create the game protocol package with the manifest and get-manifest**
  - **Goal:** `@arcturus/game-protocol` exports the manifest schema and the get-manifest route, generates its OpenAPI document, and commits it with tests that fail when it's stale.
  - **Files:**
    - `packages/game-protocol/package.json`:
      - `@arcturus/game-protocol`, private, `type: module`;
      - `exports` `"."` pointing at `./src/index.ts`;
      - a `generate` script, `node src/generate.ts`;
      - `@hono/zod-openapi` and `zod` as dependencies, on the versions `service-runtime` uses.
    - `packages/game-protocol/tsconfig.json`: extends `../../tsconfig.base.json`, like the other packages.
    - `packages/game-protocol/src/manifest.ts`, holding these schemas, each exported with its inferred type:
      - `localizedText`;
      - `gameOptionDefinition`, a discriminated union on `type` with the default refinements;
      - `suggestedMatchSettings`;
      - `gameManifest`;
      - `protocolMajor`.
    - `packages/game-protocol/src/get-manifest.ts`: `getManifestRoute`, `createRoute({ method: "get", path: "/get-manifest", responses: { 200: gameManifest as JSON } })`.
    - `packages/game-protocol/src/routes.ts`: `gameProtocolRoutes`, the list of every route.
    - `packages/game-protocol/src/document.ts`: `gameProtocolDocument()`, which registers each route in `gameProtocolRoutes` on a bare `OpenAPIHono`'s `openAPIRegistry` and returns `getOpenAPI31Document({ openapi: "3.1.0", info: { title: "Arcturus game protocol", version: "1" } })`. Its return type is the library's document type.
    - `packages/game-protocol/src/generate.ts`: writes `gameProtocolDocument()` to `openapi.json` at the package root, as JSON with two-space indentation and a final newline.
    - `packages/game-protocol/src/index.ts`: the barrel for the main export.
    - `packages/game-protocol/openapi.json`: generated by `vp run --filter @arcturus/game-protocol generate`, then committed.
    - `vite.config.ts`: an override for `packages/*-protocol/**` that applies `productionImportBans` without `zodOpenApiBan`, placed so that the test-file override still wins for test files.
    - `packages/game-protocol/README.md`: a package README that follows `docs/develop/writing-docs.md#package-readmes`. It covers what the package holds, its exports, how to regenerate `openapi.json`, and testing.
    - `docs/patterns/protocol-package.md`: fill in the Exemplar.
  - **Read first:** [protocol-package](../../../../docs/patterns/protocol-package.md); [ADR 0082](../../../../docs/adr/0082-shape-the-game-manifest-for-protocol-major-1.md) and [ADR 0083](../../../../docs/adr/0083-define-game-options-as-ordered-typed-definitions.md); `packages/service-runtime/src/app/api-page.ts` (how a 3.1 document is generated today). Before writing the generator, look up `OpenAPIHono`'s `openAPIRegistry.registerPath` and `getOpenAPI31Document` with context7.
  - **Establishes:** [protocol-package](../../../../docs/patterns/protocol-package.md)
  - **Tests:**
    - `packages/game-protocol/src/manifest.test.ts`, describe `gameOptionDefinition`:
      - `an enum option parses`
      - `a multiEnum option parses`
      - `an integer option parses`
      - `a boolean option parses`
      - `an option without a default is rejected`, run with `test.for` over each type
      - `an enum default that isn't one of its values is rejected`
      - `a multiEnum default with a value it doesn't define is rejected`
      - `an integer default outside its bounds is rejected`
    - The same file, describe `gameManifest`:
      - `a manifest with two options sharing a key is rejected`
      - `a manifest for another protocol major is rejected, but its major can still be read` (with `protocolMajor`)
    - `packages/game-protocol/src/document.test.ts`:
      - `the committed OpenAPI document is what the package generates`, which reads `openapi.json`, parses it and compares it with `toStrictEqual` against `gameProtocolDocument()` passed through a JSON round trip;
      - `the document lists every route of the protocol`.
  - **Check:** `vp check packages/game-protocol docs/patterns/protocol-package.md vite.config.ts` and `vp test packages/game-protocol` (the user runs the tests, because they need Docker)

- [x] **3. Create rock-paper-scissors' contract package**
  - **Goal:** `@arcturus/rock-paper-scissors-contract` exports the game option keys that the service (and later the agents) use.
  - **Files:**
    - `games/rock-paper-scissors/contract/package.json`: `@arcturus/rock-paper-scissors-contract`, private, `type: module`, `exports` `"."` pointing at `./src/index.ts`, with `zod`.
    - `games/rock-paper-scissors/contract/tsconfig.json`.
    - `games/rock-paper-scissors/contract/src/game-options.ts`: `gameOptionKey = z.enum(["rounds"])` and its type `GameOptionKey`.
    - `games/rock-paper-scissors/contract/src/index.ts`: the barrel.
    - `games/rock-paper-scissors/contract/README.md`: holds the game contract's shapes, so far the option keys. It says that only this game's service and agents import it (ADR 0081), and that the game contract doc comes in ticket 14.
  - **Read first:** [ADR 0081](../../../../docs/adr/0081-give-each-core-game-a-shared-contract-package.md).
  - **Tests:** none. The package holds a constant, and step 5's tests use it.
  - **Check:** `vp check games/rock-paper-scissors/contract`

- [x] **4. Create the rock-paper-scissors game service skeleton**
  - **Goal:** `@arcturus/rock-paper-scissors-service` starts on port 3100 with health checks and its API page, and has no database or worker. The build stays green.
  - **Files:**
    - `games/rock-paper-scissors/service/package.json`:
      - `@arcturus/rock-paper-scissors-service`, private, `type: module`;
      - `dev` and `start` scripts, like the example service's but without `graphile-migrate`;
      - dependencies: `@arcturus/service-runtime`, `@arcturus/game-protocol`, `@arcturus/rock-paper-scissors-contract`, `dotenv`, `zod`;
      - dev dependencies: `@arcturus/service-testing` and `@types/node`.
    - `games/rock-paper-scissors/service/tsconfig.json`.
    - `games/rock-paper-scissors/service/src/config.ts`: `parseConfig` and `loadConfig`, with `PORT`, `logSettings` and `apiPageSettings`. The `Config` is `{ port, log, apiPage }`.
    - `games/rock-paper-scissors/service/src/app.ts`: `Deps { config }`, and `createApp(deps)` built from `createServiceApp({ apiPage: { ...deps.config.apiPage, title: "Rock-paper-scissors game service" } })` with no db or worker, plus `AppType`.
    - `games/rock-paper-scissors/service/src/main.ts`: loads the config, configures the log and starts the server. The `ConfigError` handling is the same as the example service's.
    - `games/rock-paper-scissors/service/src/test/test.ts`: `createServiceTest` with no `database`, `testConfig` `{ PORT: "0", API_PAGE_ENABLED: "true" }`, and `createDeps` returning `{ config }`.
    - `games/rock-paper-scissors/service/.env.development`:
      - `PORT=3100`, with a comment linking the port table;
      - the log and API page settings, with the same keys as the example service's.

      Claude can't read `.env.development` files, so ask the user for the example's keys, or hand them the file's content to check.

    - `games/rock-paper-scissors/service/README.md`: what the service is (so far only its manifest), running it on port 3100 with its API page, and testing.
  - **Read first:** [service-composition-root](../../../../docs/patterns/service-composition-root.md), [service-api-test](../../../../docs/patterns/service-api-test.md); `services/example/src/{config,app,main}.ts` and `services/example/src/test/test.ts` as the model.
  - **Tests:** `games/rock-paper-scissors/service/src/health.test.ts`: `the service is live` and `the service is ready`, mirroring `services/example/src/health.test.ts` without the database checks.
  - **Check:** `vp check games/rock-paper-scissors/service` and `vp test games/rock-paper-scissors/service` (run by the user)

- [x] **5. Serve the manifest from get-manifest**
  - **Goal:** `GET /get-manifest` answers rock-paper-scissors' manifest, registered from the game protocol's `getManifestRouteConfig`.
  - **Files:**
    - `games/rock-paper-scissors/service/src/get-manifest/manifest.ts`: `manifest`, of type `GameManifest`, with these values:
      - `protocolVersion: 1` and `version` `"0.1.0"`;
      - `name` and `description` in `en`;
      - `playerCounts: [2]`, and `results: { canTie: true, hasScores: true }`;
      - one integer option keyed `gameOptionKey.enum.rounds`, with an `en` name and description, `minimum: 1`, `maximum: 99` and `default: 3`;
      - no `suggestedMatchSettings`.
    - `games/rock-paper-scissors/service/src/get-manifest/route.ts`: `getManifestRoute()`, which is `createApiApp().openapi(getManifestRouteConfig, (c) => c.json(gameManifest.parse(manifest), 200))`.
    - `games/rock-paper-scissors/service/src/app.ts`: route the slice at the root, so it's served at `/get-manifest`.
    - `games/rock-paper-scissors/service/src/api-page.test.ts`: `the document lists every route the service serves` (`/get-manifest` and the health routes, with `undocumentedRoutes` empty), modelled on the example service's.
  - **Read first:** [vertical-slice](../../../../docs/patterns/vertical-slice.md) (the flat-service rules), [service-api-test](../../../../docs/patterns/service-api-test.md); `services/example/src/messaging/get-message/route.ts` and `services/example/src/api-page.test.ts`.
  - **Tests:** `games/rock-paper-scissors/service/src/get-manifest/get-manifest.test.ts`, which requests through the `client` fixture and parses every response with `gameManifest` from `@arcturus/game-protocol`:
    - `the manifest parses with the game protocol's schema`
    - `the manifest says two players, with ties possible and scores carried`
    - `the manifest defines rounds as an integer option from 1 to 99 with a default of 3`
    - `the manifest has no suggested match settings`
  - **Check:** `vp check games/rock-paper-scissors/service` and `vp test games/rock-paper-scissors/service` (run by the user)

- [x] **6. Document the new packages and the port**
  - **Goal:** the codebase guide lists the three packages, and the port table allocates 3100.
  - **Files:**
    - `docs/develop/codebase.md`: list `@arcturus/game-protocol` under the shared packages, in a sentence or a new list beside the three shared by every service, linking the protocol-package pattern. Name rock-paper-scissors' contract package and its game service as the first `games/<game>/contract` and `games/<game>/service`.
    - `docs/develop/local-development.md`: add a "Rock-paper-scissors game service | 3100" row to the Ports table.
    - `docs/develop/tech-stack.md`: check the API routes row. Change it only if it says something the protocol package contradicts.
  - **Read first:** `docs/develop/writing-docs.md` (load the `writing-docs` skill).
  - **Tests:** none.
  - **Check:** `vp fmt --check docs/develop/codebase.md docs/develop/local-development.md`

**7. Acceptance criteria**, checked at the test boundary:

- [x] The game service answers get-manifest with a manifest that parses with the game protocol package's schema: proven by `the manifest parses with the game protocol's schema` in `games/rock-paper-scissors/service/src/get-manifest/get-manifest.test.ts`.
- [x] The manifest says two players, `canTie` and `hasScores` true, and defines `rounds` as an integer option from 1 to 99 with a default of 3: proven by `the manifest says two players, with ties possible and scores carried` and `the manifest defines rounds as an integer option from 1 to 99 with a default of 3` in the same file.
- [x] The game protocol's OpenAPI document is committed, and CI fails when it differs from what the package generates: proven by `the committed OpenAPI document is what the package generates` in `packages/game-protocol/src/document.test.ts`, run by `vp test` in the quality gate's test job.
- [x] An option definition of each type (`enum`, `multiEnum`, `integer`, `boolean`) parses, and one without a default is rejected: proven by the `an … option parses` tests and `an option without a default is rejected` in `packages/game-protocol/src/manifest.test.ts`.
- [x] The codebase guide lists the game protocol package, rock-paper-scissors' contract package and its game service: proven by step 6's change to `docs/develop/codebase.md`, checked by reading it.

## Notes

- 2026-12-13: Step 5 renamed the protocol's route export from `getManifestRoute` to `getManifestRouteConfig` (protocol-package rule 3 changed to match, agreed with the developer), so the slice's factory can be `getManifestRoute` as vertical-slice rule 4 names it. Step 2 still shows the old name. Vertical-slice rule 8 gained a sub-rule for slices that implement a protocol endpoint, and its Exemplar now names the flat variant.
- 2026-12-13: Step 5's `getManifestRoute()` takes no `deps`, because an unused parameter fails lint.
- 2026-12-13: After review R1.1: option keys must be camelCase (`/^[a-z][a-zA-Z0-9]*$/u`), enum values distinct, and a multiEnum default free of repeats; ADR 0083 records the rules.
- 2026-12-13: After review R2.1: `@asteasolutions/zod-to-openapi` copies a regex's flags into the published `pattern`, so `optionKey` publishes its pattern through `.meta({ pattern })`; protocol-package rule 4 says so.
- 2026-12-13: After review R2.2 and R2.3: option keys also exclude names every JavaScript object inherits (`constructor`, `toString`, …), and a multiEnum default publishes `uniqueItems`; ADR 0083 updated.
