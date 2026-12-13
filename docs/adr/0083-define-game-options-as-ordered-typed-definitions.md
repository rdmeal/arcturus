---
type: adr
status: accepted
date: 2026-12-13
summary: A game manifest's options are an array of definitions with unique keys, each an enum, multiEnum, integer or boolean option with a localized name and description and a required default that fits its type, so display order survives every author's JSON library and every option can be defaulted when start match leaves it out.
tags: [game-protocol]
---

# Define game options as an ordered list of typed definitions with required defaults

## Context

A game option is a setting a game defines in its manifest for tournaments to choose, which the platform passes to the game without understanding it. The platform still has to show each option to a user, check a chosen value against it, and fill in its default: the tournament runner resolves every option's default when a tournament is created ([Store tournament settings complete, with per-stage overrides](./0063-store-tournament-settings-complete-with-per-stage-overrides.md)), and a game service applies its own default for any key missing from start match ([Have games default option keys missing from start match](./0074-have-games-default-option-keys-missing-from-start-match.md)).

The walking skeleton's spec sets four option types: `enum`, `multiEnum`, `integer` and `boolean`. The manifest is part of the game protocol, so the shape chosen here is fixed for protocol major 1 ([Version the game protocol by major version from its first publication](./0065-version-the-game-protocol-by-major-version.md)). Authors write manifests in any language, and JSON object key order isn't preserved by every language's JSON library.

## Decision

We will define a manifest's `options` as an array of option definitions, in the order the game wants them shown, with keys unique within the array. Each definition has:

- a `key`, the name the option's value is passed under, in camelCase (a lowercase letter, then letters and digits), and never a name every JavaScript object inherits, such as `constructor` or `toString`, so it is always a safe property name;
- a `name` and a `description`, as localized text (see [Shape the game manifest for protocol major 1](./0082-shape-the-game-manifest-for-protocol-major-1.md));
- a `type`, and fields for that type:
  - **`enum`:** `values`, a non-empty list of `{ value, name }` with `value` a string, distinct within the list, and `name` localized text, and a `default` that is one of the values;
  - **`multiEnum`:** the same `values`, and a `default` that is a list of some of them, none repeated;
  - **`integer`:** an integer `minimum` and `maximum`, with the minimum no greater than the maximum, and a `default` between them;
  - **`boolean`:** a boolean `default`.

Every definition has a `default`. A definition without one, or with one that doesn't fit its type, makes the manifest invalid.

## Consequences

- A key such as `__proto__`, which a JavaScript object treats as its prototype, or `constructor`, which every object inherits and so reads as set when a game fills in a missing option, can't reach the runner's stored settings or a game's options, and a chosen enum value always has one label.
- The frontend shows options in the order the game chose, whichever language the game is written in.
- Every option can always be defaulted, by the runner when a tournament is created and by the game when start match leaves its key out.
- The checks that a default fits its type, that keys and enum values have no repeats, and that a key isn't an inherited name can't be expressed in the generated OpenAPI document. They live in the zod schema, and the game-author guide states them. The key's camelCase pattern and a multiEnum default's lack of repeats are published in the document as well.
- The four types are a closed set within major 1. Adding a type is additive only for receivers that ignore what they don't know, so a new type needs care: a runner that can't show or check it has to treat the option, or the game, as it would any other unsupported feature.
- Options can't depend on each other, such as one option's range depending on another's value. A game that needs that checks the combination itself and rejects it at start match.

## Alternatives considered

- **A record keyed by option key:** keys are unique by construction, but display order depends on each author's JSON library.
- **An optional default:** lets an option require a choice, but leaves the runner unable to complete a tournament's settings and the game unable to default a missing key.
