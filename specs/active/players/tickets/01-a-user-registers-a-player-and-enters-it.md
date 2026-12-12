---
type: ticket
status: ready
blocked-by: []
scopes: [tournament-runner]
---

# 01: A user registers a player and enters it in a tournament

Part of [the spec](../spec.md); delivers user stories 1, 2, 3, 5 and 6.

## What to build

A user registers an agent or a human player of their own for a game, and enters it in a tournament beside the house agents.

- **Registering** takes the player's game, URL, name and protocol major, which defaults to `1`; any other major is refused with a `400`, because the gateway can only send major `1`. The URL isn't checked. The runner generates the player secret in Standard Webhooks' format and returns it in the response, and never again through its API. The player is owned by the fixed local user.
- **Listing and viewing** a user's players shows each one's game, URL, name and major, and whether it has a secret and when that was created, never the secret. Logs redact the secret.
- **Entering:** listing a game's players for a tournament now returns the user's own players of that game as well as its house agents, and creating a tournament accepts them as entrants. A player of another game is refused.
- **The player lookup** that the gateway calls returns a registered player's URL, secret and major, with the house-agent flag off.

## Acceptance criteria

- [ ] Registering a player returns it with a secret in Standard Webhooks' `whsec_` format.
- [ ] Listing and viewing the user's players never shows the secret, only whether one exists and when it was created.
- [ ] Registering with a major other than `1` is a `400` with zod's issue codes; leaving it out gives `1`.
- [ ] Listing a game's players includes the user's players of that game and leaves out those of other games.
- [ ] A tournament can be created with the user's player as an entrant; a player of another game is a `400`.
- [ ] The player lookup returns a registered player's URL, secret and major, with the house-agent flag off.
- [ ] No log line written while registering or looking up a player contains its secret.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Sign requests to players with Standard Webhooks, keyed by one player secret](../../../../docs/adr/0078-sign-requests-to-players-with-standard-webhooks.md) and [Version the player protocol by major version, declared when a player is registered](../../../../docs/adr/0075-version-the-player-protocol-by-major-declared-at-registration.md).
- Ownership checks are out of scope: the fixed local user owns every player.
