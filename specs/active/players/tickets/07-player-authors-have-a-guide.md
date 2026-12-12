---
type: ticket
status: ready
blocked-by: ["05"]
scopes: [arcturus]
---

# 07: Player authors have a guide

Part of [the spec](../spec.md); delivers user story 15.

## What to build

A player author can write a player in any language from the player protocol's OpenAPI document and one guide.

The guide, for authors, links the committed OpenAPI document and says what it can't: replying now or later, and the deadline; how each response status is treated; verifying Standard Webhooks signatures (recommended); the player secret as a bearer token when replying later; that players may read `traceparent`; the `409` for a request that has closed; one service hosting many players, routed by player ID or path; staying stateless and using `previousAttempt` for feedback; and that private addresses are refused unless the operator allows them.

## Acceptance criteria

- [ ] The guide covers every point above and links the player protocol's committed OpenAPI document.
- [ ] It links each game's rules and game contract docs for what a player sees, and rock-paper-scissors' as an example.
- [ ] The game-author guide and the guide link each other where they meet.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- Follow the writing-docs guide: the guide goes in `docs/extend/`.
