---
type: adr
status: accepted
date: 2026-12-12
summary: The operator config is a JSONC file, named by OPERATOR_CONFIG_PATH, parsed with Microsoft's jsonc-parser and validated with zod, and read only by the tournament runner, so operators get comments and trailing commas without YAML's implicit typing; the player gateway's settings stay environment variables.
tags: [backend, tooling]
---

# Write the operator config in JSONC

## Context

The operator config is an installation's configuration, owned by the operator: each game service's ID, its private URL and its public base URL ([Identify each game by an ID from the operator config](./0069-identify-each-game-by-an-id-from-the-operator-config.md)), the house agents, the default match settings, and the result poll interval ([Poll game services for match results](./0068-poll-game-services-for-match-results.md)). It is nested and hand-edited, so it doesn't fit flat environment variables, and operators will want to leave comments in it. Secrets never go in it: they come from the environment.

Each service's `config.ts` is the only code that knows where configuration comes from, and validates it with zod ([Load configuration only in each service's config module](./0031-load-configuration-only-in-each-services-config-module.md)). It was already agreed that an environment variable names the file, and that locally it points at a committed example, so the system runs straight after a clone.

The format was left open when the operator config's contents were decided. YAML allows comments, but types values implicitly (an unquoted `no` or `NO` becomes `false` in YAML 1.1 parsers, the "Norway problem"), and its indentation rules are easy to get wrong in a file edited by hand. Plain JSON has neither problem, but allows no comments or trailing commas. JSONC is JSON with both. In December 2026, Microsoft's `jsonc-parser` (3.3.1, no dependencies) is the parser VS Code uses for its own JSONC settings, and it reports parse errors with their offsets. The repository already has JSONC config (`postgres-language-server.jsonc`).

## Decision

We will write the operator config as a JSONC file.

- `OPERATOR_CONFIG_PATH` names the file. The tournament runner's `.env.development` points it at a committed development config beside the runner.
- The runner's `config.ts` parses it with `jsonc-parser`, reports parse errors with their offsets, and validates the result with zod.
- Only the tournament runner reads it. The player gateway's settings (the delivery attempt timeout, the private-host allowlist, worker concurrency) are its own environment variables, and the gateway learns which players are house agents from the runner's player lookup. So the extra private hosts or CIDRs that [Guard deliveries to players against SSRF when the connection is made](./0077-guard-player-deliveries-against-ssrf-at-connect-time.md) lets the operator config allow are an environment variable of the gateway, set by the operator, not an entry in this file.
- A secret, such as a house agent's player secret, is never in the file. The file names the environment variable that holds it.

## Consequences

- Operators can comment their config and leave trailing commas, and a value is never retyped behind their back.
- Every value still passes through one zod schema, so a mistake fails at startup with a message that names the field.
- `jsonc-parser` is a new dependency of the runner, through the usual supply-chain checks ([Guard the dependency supply chain](./0020-guard-the-dependency-supply-chain.md)).
- Editors get no completion or validation for the file. A JSON Schema generated from the zod schema could give them that later, at the cost of a second generated artefact to keep current.
- Changing the format once operators have files means a migration for each of them, so this is hard to reverse.

## Alternatives considered

- **YAML:** comments, but implicit typing and indentation mistakes in a hand-edited file.
- **Plain JSON:** no new dependency, but no comments or trailing commas for a file that operators edit.
