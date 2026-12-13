---
type: guide
---

# Codebase

Where code lives in this repository, and what may import what. How the running parts fit together is in [Architecture](../ARCHITECTURE.md).

## Layout

Every package has its own `package.json` and declares everything it imports ([Organise the repository as pnpm package-based workspaces](../adr/0016-organise-the-repository-as-pnpm-workspaces.md)). Every package also has a `README.md`; what it holds is in [Writing docs](./writing-docs.md#package-readmes).

| Folder                  | What it holds                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`              | The web frontend                                                                                                                                                                            |
| `services/<service>`    | A platform service: the tournament runner or the player gateway                                                                                                                             |
| `packages/<name>`       | Shared libraries that services, games and tools import                                                                                                                                      |
| `games/<game>/service`  | A core game's game service                                                                                                                                                                  |
| `games/<game>/agents`   | One service hosting all of that game's core agents                                                                                                                                          |
| `games/<game>/contract` | That game's game contract, as zod schemas its service and agents share                                                                                                                      |
| `tests/system`          | System tests, which run every backend service together ([Test the services together with system tests run as child processes](../adr/0080-test-the-services-together-with-system-tests.md)) |
| `tools/<name>`          | Repo tooling: CI helpers, repo checks, lint rules, generators                                                                                                                               |
| `infra/`                | Files local infrastructure mounts, such as Postgres init SQL                                                                                                                                |

`compose.yaml` at the root runs the local infrastructure ([Run infrastructure in Compose and services on the host](../adr/0030-run-infrastructure-in-compose-and-services-on-the-host.md)).

## What may import what

- **Services and games** import from `packages/` only, never from each other. The one exception: a core game's service and agents also import that game's contract package ([Give each core game a contract package its service and agents share](../adr/0081-give-each-core-game-a-shared-contract-package.md)).
- **Core games and agents** use only the game protocol and player protocol, never platform internals, just as an author's would ([Extend Arcturus only through published protocols](../adr/0004-extend-arcturus-through-published-protocols.md)).
- **`tools/`** and **`infra/`** are never imported by services or games.
- **Production code** never imports test-only code or test libraries. Where test-only code lives is in [Service API tests](../patterns/service-api-test.md), and how lint enforces this is in [Linting](./linting.md).

## Inside a package

A package's public API is only what its `package.json` `exports` name, and code outside the package imports nothing else. Once a package's `src/` has more than a handful of files, group them in folders by capability, each holding its files and their tests. Folders inside a package have no barrel files (an `index.ts` that re-exports its folder): files import each other by direct path, because barrels invite import cycles and hide where a symbol is defined. The one barrel is the file the main export points at.

## Inside a service

Every service has the same shape: vertical slices in `src/<area>/<slice>/`, one per command, query or job, behind a task-based API (`POST` commands, `GET` queries, at `/<area>/<slice>`), or in `src/<slice>/` at `/<slice>` in a service with only one capability, such as a game service; dependencies wired by hand in `main.ts`; lifecycle and health checks from a shared `service-runtime` package. How to write each part is in [`patterns/`](../patterns/), and the reasons in [Structure services as vertical slices with a task-based API](../adr/0021-structure-services-as-vertical-slices.md) and the ADRs that follow it.

Three packages are shared by every service:

- **`packages/service-runtime`** (`@arcturus/service-runtime`): server start-up, graceful shutdown, health checks, the database wrapper, background jobs and their worker, domain errors as problem details, the logger, settings parsing and the telemetry entry point.
- **`packages/service-testing`** (`@arcturus/service-testing`): the test harness that API tests are built on. It is only ever a dev dependency.
- **`packages/test-database`** (`@arcturus/test-database`): the tests' Postgres container and a fresh database for each test, used by `service-testing` and by `service-runtime`'s own tests. It is only ever a dev dependency.

A service with a database also uses **`packages/migrations`** (`@arcturus/migrations`, [README](../../packages/migrations/README.md)): the Graphile Migrate settings its `gmrc.ts` exports. It is only ever a dev dependency.

Protocol packages follow the [Protocol package](../patterns/protocol-package.md) pattern. Services and games import them; they aren't shared by every service:

- **`packages/game-protocol`** (`@arcturus/game-protocol`): the game protocol's zod schemas, route values and committed OpenAPI document. See its [README](../../packages/game-protocol/README.md).

The first game is rock-paper-scissors. Its contract package is `games/rock-paper-scissors/contract` (`@arcturus/rock-paper-scissors-contract`, [README](../../games/rock-paper-scissors/contract/README.md)), and its game service is `games/rock-paper-scissors/service` (`@arcturus/rock-paper-scissors-service`, [README](../../games/rock-paper-scissors/service/README.md)).

`services/example` is a temporary example service. It sets the patterns' exemplars until real services replace it.

`services/tournament-runner` (`@arcturus/tournament-runner`, [README](../../services/tournament-runner/README.md)) is the tournament runner. It reads the operator config and lists the games in it.
