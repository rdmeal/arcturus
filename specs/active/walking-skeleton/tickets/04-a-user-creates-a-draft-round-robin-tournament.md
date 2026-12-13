---
type: ticket
status: ready
blocked-by: ["03"]
scopes: [tournament-runner]
---

# 04: A user creates a draft round robin tournament

Part of [the spec](../spec.md); delivers user stories 4, 6, 7 and 8 (at create).

## What to build

A user chooses a game, its house agents as entrants, and the tournament's settings, and gets a draft tournament back.

- **A fixed local user** is supplied by a middleware and owns every tournament created. Tournaments have an owner from their first migration.
- **Listing players** for a game returns the house agents that play it.
- **Creating a draft** takes a flat request: the game, the entrants (players, the same one allowed more than once), game options, match settings, the format (round robin) and its format options (win, draw and loss points from 0 to 100 with win ≥ draw ≥ loss, and legs from 1 to 10). The runner fills in missing values from the chain of defaults and stores the tournament's game options and match settings complete, with the game's version, plus one stage holding the format options and sparse overrides. Each entrant has its own identity and a label (such as "random #2").
- **Validation** checks the values against the game's current manifest and the format's needs (round robin needs a game that allows two players, and at least two entrants); a failure is a `400` whose issues carry zod's codes.
- **Getting a tournament** returns its status (draft), game, entrants, settings and format.

## Acceptance criteria

- [ ] Listing players for a game returns that game's house agents.
- [ ] Creating a tournament returns a draft owned by the fixed local user, with every game option and match setting filled in.
- [ ] Values left out are filled from the chain of defaults, and values given are kept.
- [ ] The same player entered twice gives two entrants with distinct labels.
- [ ] An unknown option key, a value outside its bounds, win points below draw points, fewer than two entrants, a player of another game, or a game that doesn't allow two players each gives a `400` with zod's issue codes.
- [ ] Getting the tournament returns what was created.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Run each tournament as a sequence of stages](../../../../docs/adr/0061-run-each-tournament-as-a-sequence-of-stages.md), [Store tournament settings complete, with per-stage overrides](../../../../docs/adr/0063-store-tournament-settings-complete-with-per-stage-overrides.md) and [Give validation issues zod's own codes for the client to translate](../../../../docs/adr/0053-give-validation-issues-zods-codes-to-translate.md).
- Ownership checks are out of scope: the fixed local user owns everything.
- Settings stored as jsonb are validated with zod when read.
