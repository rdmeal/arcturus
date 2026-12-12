---
type: ticket
status: ready
blocked-by: ["06"]
scopes: [arcturus, rock-paper-scissors]
---

# 07: House agents answer decision requests

Part of [the spec](../spec.md); delivers user story 14 (verifying signatures).

## What to build

The four rock-paper-scissors house agents exist and answer decision requests as the player protocol says.

- **The player protocol package** holds the envelope a player receives (what the game sent, plus the protocol version, the player ID and the game ID), the reply a player answers with, the `previousAttempt` shape and its error codes, and the routes on both sides. Its OpenAPI document is committed and kept current by CI, like the game protocol's. The game protocol imports the shared pieces from it, never the reverse.
- **The agents service** serves each agent at its own path: `random` plays at random; `counter` plays what beats the opponent's last action; `constant` repeats its own first action; `cycle` plays rock, paper, scissors in turn from its own last action. Each picks at random when there is no history, and keeps no state between requests.
- **Every request is verified** with Standard Webhooks' official package and the agent's player secret from the environment. A request with a missing or bad signature is refused.

## Acceptance criteria

- [ ] Each agent answers a valid decision request with a `200` and an action that parses with rock-paper-scissors' contract package.
- [ ] `counter`, `constant` and `cycle` each choose the expected action for a given history and seat.
- [ ] With no history, each agent answers with one of the three actions.
- [ ] A request with a missing or wrong signature is refused, and the agent doesn't play.
- [ ] The player protocol's OpenAPI document is committed, and CI fails when it is stale.
- [ ] The codebase guide lists the player protocol package and the agents service.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Sign requests to players with Standard Webhooks, keyed by one player secret](../../../../docs/adr/0078-sign-requests-to-players-with-standard-webhooks.md), [Version the player protocol by major version, declared when a player is registered](../../../../docs/adr/0075-version-the-player-protocol-by-major-declared-at-registration.md) and [Extend Arcturus only through published protocols](../../../../docs/adr/0004-extend-arcturus-through-published-protocols.md).
- The agents service has no database.
