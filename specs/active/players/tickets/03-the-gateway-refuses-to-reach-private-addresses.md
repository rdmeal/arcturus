---
type: ticket
status: ready
blocked-by: []
scopes: [player-gateway]
---

# 03: The gateway refuses to reach private addresses

Part of [the spec](../spec.md); delivers user stories 7 and 8.

## What to build

The player gateway can't be used to reach the installation's own network through a player's URL.

- **Every delivery is guarded** where the connection is made: each resolved address is checked against the blocked ranges (loopback, private, link-local, CGNAT, multicast, unspecified and cloud metadata, for IPv4 and IPv6, including IPv4-mapped IPv6 forms), and a URL whose host is an IP literal is checked before the request. Redirects are never followed, and response bodies are capped at 64 KiB.
- **House agents are exempt** by their registry entry, not their URL, so a user's player registered at a house agent's private URL is still refused.
- **The operator may allow** extra private hosts or CIDRs through a gateway environment variable.
- **A refused address is an invalid response**, reported to the game with a readable message, with no retry.

## Acceptance criteria

- [ ] A real server on `127.0.0.1` is refused, and reached once `127.0.0.1` is in the allowlist.
- [ ] An IP-literal URL in a blocked range is refused before any connection.
- [ ] An IPv4-mapped IPv6 address of a blocked IPv4 address is refused.
- [ ] A public-looking host that resolves to a private address is refused.
- [ ] A house agent at a private address is reached; a user's player at the same URL is refused.
- [ ] A redirect is reported as an invalid response and not followed; a body over 64 KiB is an invalid response.
- [ ] A refused address reaches the game as an invalid-response decision outcome.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Guard deliveries to players against SSRF when the connection is made](../../../../docs/adr/0077-guard-player-deliveries-against-ssrf-at-connect-time.md), [Classify each player response as an action, a retry or an invalid response](../../../../docs/adr/0076-classify-player-responses-as-action-retry-or-invalid.md) and [Write the operator config in JSONC](../../../../docs/adr/0079-write-the-operator-config-in-jsonc.md) (why the allowlist is a gateway environment variable).
- MSW intercepts requests before undici connects, so the guard has its own tests with a real local server and a stubbed resolver. Planning decides whether the guard lives in the gateway or the shared runtime.
