# @arcturus/tournament-runner

The tournament runner. For now it reads the operator config and lists the games in it at `GET /game-catalogue/list-games`. Each game is listed in the operator config's order, with its ID, its name and description (language-tagged text from its game manifest, or `null` if it has never answered with a good one) and whether it is available. Manifests are fetched with a 30-second cache and the last good one is stored, so a game that stops answering keeps its name. Why a game is unavailable is logged at `warn`.

It's built like every service: see the [service composition root](../../docs/patterns/service-composition-root.md) pattern. It has its own database.

## Operator config

The operator config is a JSONC file: JSON that allows comments and trailing commas. Why it's JSONC is in [Write the operator config in JSONC](../../docs/adr/0079-write-the-operator-config-in-jsonc.md). The `OPERATOR_CONFIG_PATH` environment variable names the file, and a relative path is resolved against this package's folder. The committed [`operator-config.development.jsonc`](./operator-config.development.jsonc) is the development config. Keep secrets out of the file: a house agent names the environment variable that holds its player secret.

The runner reads the file once, at start-up, and refuses to start if it's invalid. A syntax error names its line and column, and an invalid value names its field. Unknown keys are rejected. Settings are loaded only in the [config module](../../docs/adr/0031-load-configuration-only-in-each-services-config-module.md).

| Field                                              | Required | What it is                                                                                                                       |
| -------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `games`                                            | yes      | The game services this installation offers. May be empty.                                                                        |
| `games[].id`                                       | yes      | The game's ID, in kebab-case, such as `rock-paper-scissors`. Unique. See [ADR 0069][game-id].                                    |
| `games[].privateUrl`                               | yes      | Where the runner reaches the game service.                                                                                       |
| `games[].publicBaseUrl`                            | yes      | The base URL of the game service as clients reach it.                                                                            |
| `houseAgents`                                      | yes      | The agents the operator runs. May be empty.                                                                                      |
| `houseAgents[].id`                                 | yes      | The house agent's ID. Unique.                                                                                                    |
| `houseAgents[].name`                               | yes      | The name shown for it.                                                                                                           |
| `houseAgents[].url`                                | yes      | The agent's endpoint, where the player gateway delivers its decision requests.                                                   |
| `houseAgents[].game`                               | yes      | The ID of the game it plays. Must be the ID of a game in `games`.                                                                |
| `houseAgents[].playerSecretVariable`               | yes      | The name of the environment variable that holds its player secret. The variable must be set and not empty.                       |
| `defaultMatchSettings`                             | no       | The installation's default match settings, used when neither the tournament nor the game's suggested match settings set a value. |
| `defaultMatchSettings.decisionDeadlineSeconds`     | no       | A positive integer.                                                                                                              |
| `defaultMatchSettings.errorBudget`                 | no       | A positive integer.                                                                                                              |
| `defaultMatchSettings.maximumMatchDurationSeconds` | no       | A positive integer.                                                                                                              |
| `resultPollIntervalSeconds`                        | yes      | How often the runner polls a game service for a match's result. A positive integer.                                              |

URLs must be absolute, such as `http://localhost:3100`.

[game-id]: ../../docs/adr/0069-identify-each-game-by-an-id-from-the-operator-config.md

## Running it

Start Postgres first with `vp run infra:up`. Then, from the repository root, `vp run --filter @arcturus/tournament-runner dev` migrates its database and starts it with file watching on port 3000, reading `.env.development`, which sets the port, the database, the log format, the API page and `OPERATOR_CONFIG_PATH`. Its API page is at `http://localhost:3000/docs`, as [Local development](../../docs/develop/local-development.md#api-pages) describes. The `start` script starts it without migrating or watching.

For `GET /game-catalogue/list-games` to show a game as available, start that game's service too.

Its database scripts (`db:watch`, `db:reset`, `db:commit` and `db:uncommit`) are described in the [database migration](../../docs/patterns/database-migration.md) pattern.

## Testing

From the repository root, with Docker running, `vp test services/tournament-runner`. Each test gets its own database, and the game services are faked with the [`game-protocol`](../../packages/game-protocol/README.md) package.
