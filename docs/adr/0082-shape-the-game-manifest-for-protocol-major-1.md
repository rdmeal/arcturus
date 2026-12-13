---
type: adr
status: accepted
date: 2026-12-13
summary: The game manifest of protocol major 1 holds protocolVersion, a free-form game version, name and description as localized text with English required, allowed player counts as a list, whether results can tie and carry scores, game options, and optional suggested match settings in whole seconds, with its major readable apart from the rest and the replay page left for a later additive field, because every field is fixed for the whole major.
tags: [game-protocol]
---

# Shape the game manifest for protocol major 1

## Context

The game manifest is how a game service describes itself to the platform: the glossary lists the game protocol version it implements, its name, its allowed player counts, what its results contain, its game options and its replay page. It is part of the published game protocol, written in zod in `@arcturus/game-protocol` ([Write the protocols in zod and publish the generated OpenAPI document](./0064-write-the-protocols-in-zod-and-publish-generated-openapi.md)). Within a major version, changes may only add ([Version the game protocol by major version from its first publication](./0065-version-the-game-protocol-by-major-version.md)), so whatever the first manifest says stays fixed until major 2.

Several facts are already settled elsewhere. The manifest declares its major as `protocolVersion`, and the tournament runner marks a game unavailable when it declares a major the runner doesn't support. Results say only whether ties can happen and whether scores are carried ([Report every match result as a placement per seat](./0058-report-match-results-as-placements-per-seat.md)). Match settings resolve through a chain of defaults whose first link is the game's suggestion ([Store tournament settings complete, with per-stage overrides](./0063-store-tournament-settings-complete-with-per-stage-overrides.md)). The web frontend is translated from the start, with English its only language for now ([Set up translations from the start](./0015-set-up-translations-from-the-start.md)).

Authors write manifests in any language, so each field has to mean the same thing to a JSON library in each of them. No game in the walking skeleton has a replay page.

## Decision

We will give the game manifest of protocol major 1 these fields:

- **`protocolVersion`:** the literal `1`. The package also exports a schema that reads only `protocolVersion`, as any positive integer, so the runner can tell a manifest for an unsupported major from an invalid one.
- **`version`:** the game's own version, a free-form non-empty string.
- **`name` and `description`:** localized text, an object of language tag to string, in which `en` is required.
- **`playerCounts`:** the allowed player counts, a non-empty list of distinct positive integers, such as `[2]`.
- **`results`:** `canTie` and `hasScores`, both booleans.
- **`options`:** the game's option definitions (see [Define game options as an ordered list of typed definitions with required defaults](./0083-define-game-options-as-ordered-typed-definitions.md)).
- **`suggestedMatchSettings`** (optional): `decisionDeadlineSeconds`, `errorBudget` and `maximumMatchDurationSeconds`, each optional and a positive integer.

The manifest has no replay page field yet. It is added, as an optional field, when the first replay page is built.

## Consequences

- Ticket by ticket, the runner reads what it needs: the major first, then the name and description to list games, the player counts and results facts to check which tournament formats a game supports, and the suggested match settings as the game's link in the chain of defaults.
- English text is always there for the frontend to fall back on, and a game can add other languages whenever the frontend supports them.
- A list of counts can say "2 or 4" as easily as "2 to 6", at the cost of listing every count for a wide range.
- Durations in whole seconds can't be misread as milliseconds or parsed as ISO 8601 durations in one language and not another, but can't express a deadline under a second.
- The game's own version is free-form, so the platform can show it but never compare two versions.
- The replay page's shape is decided when one exists, instead of guessed now. Until then, the frontend always falls back to the decision log.
- Any field here can only be widened, never renamed or narrowed, until major 2.

## Alternatives considered

- **A minimum and maximum player count:** simpler for ranges, but can't express a game that allows only some counts in a range.
- **A replay page field now:** every later decision about replay pages would have to fit a shape chosen before any was designed.
- **`protocolVersion` as any integer in the main schema:** one schema instead of two, but a manifest for major 2 would then parse as if it were major 1.
