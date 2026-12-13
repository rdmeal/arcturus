---
type: ticket
status: ready
blocked-by: ["01"]
scopes: [tournament-runner]
---

# 02: A user rotates a player's secret

Part of [the spec](../spec.md); delivers the tournament runner's side of user story 4.

## What to build

A user who thinks their player's secret has leaked replaces it, and the old one stops working at once.

Rotating returns a new secret, shown this once, and replaces the old one with no grace period. The creation time the API shows changes to the rotation time. The player lookup returns the new secret from then on, so the gateway signs with it and accepts only it.

## Acceptance criteria

- [ ] Rotating returns a new secret in Standard Webhooks' format, different from the old one.
- [ ] After rotating, the player lookup returns only the new secret.
- [ ] Viewing the player shows the new creation time, and never the secret.
- [ ] Rotating an unknown player is a `404` problem.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Sign requests to players with Standard Webhooks, keyed by one player secret](../../../../docs/adr/0078-sign-requests-to-players-with-standard-webhooks.md).
- That the gateway refuses the old secret on submit-action is checked in ticket 05.
