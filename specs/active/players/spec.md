---
type: spec
status: ready
scopes: [arcturus, tournament-runner, player-gateway]
created: 2026-12-12
---

# Players

## Problem

After the [walking skeleton](../walking-skeleton/spec.md), only house agents can play. A user can't enter an agent of their own, and a human player has no way to take part, because a player must answer each decision request in the same HTTP response.

Opening registration to users brings risks the skeleton could ignore. A registered URL could point the player gateway at the installation's private network or a cloud metadata address. A player has no secret of its own to check that a request really came from this installation. When a match goes wrong, nobody can see what was asked and what came back, so neither a user nor a player author can tell why a player forfeited.

## Solution

A user registers players of their own, and enters them in tournaments beside the house agents.

- **Registration:** a user registers a player for one game with its URL, and is shown its player secret once. They can list their players, view one, and rotate its secret.
- **A guard on every delivery:** the player gateway refuses to connect to private and other internal addresses, follows no redirects and caps response bodies, unless the address belongs to a house agent or a host the operator has allowed. A refused address is the player's fault, so it counts against the error budget.
- **Reply later:** a player may acknowledge a decision request and submit its action to the gateway before the deadline, presenting its player secret.
- **The decision log:** the gateway records every decision request, every delivery attempt and what came back. A user reads a finished match's decision log through the tournament runner.
- **A guide for player authors** says what the player protocol's OpenAPI document can't.

## User stories

1. As a user, I want to register a player for a game with its URL, so that I can enter my own agent or human player in tournaments.
2. As a user, I want to be shown my player's secret once, when I register it, so that I can configure my player to verify requests and reply later, and nobody can read the secret back afterwards.
3. As a user, I want to list my players and view one, seeing whether it has a secret and when it was created but never the secret itself, so that I can manage my players safely.
4. As a user, I want to rotate my player's secret, with the old one refused at once, so that a leaked secret stops working.
5. As a user, I want to enter my own players in a tournament beside house agents, as long as they play the tournament's game, so that my agent competes.
6. As a user, I want registration to refuse a protocol major other than `1`, so that I don't register a player the gateway can't serve.
7. As an operator, I want the gateway never to reach a private, loopback, link-local or metadata address on a player's behalf, so that a registered URL can't be used to reach my network.
8. As an operator, I want to allow particular private hosts or ranges for players, so that players on my own network can take part.
9. As a player, I want to acknowledge a decision request and submit my action later, before the deadline, so that a person or a slow agent can take part.
10. As a player, I want a clear answer when I submit an action: accepted; malformed, with the request still open and no cost to my error budget; a bad secret; an unknown request, or one that isn't mine; or a request already closed, so that I can tell what happened.
11. As an operator, I want the gateway to ignore trace context a player sends, so that an untrusted player can't attach itself to Arcturus's traces.
12. As a user, I want to read a finished match's decision log, with every decision request, delivery attempt, response, reply-later submission and decision outcome, so that I can see why a player won, lost or forfeited.
13. As a user, I want a running match's decision log to stay hidden, so that nobody sees a seat's hidden view while the match can still be affected.
14. As a user, I want the decision log never to contain a match token, a player secret or a signature, so that reading it can't leak a credential.
15. As a player author, I want a guide to replying now or later, the deadline, how each response status is treated, verifying signatures, the player secret, `traceparent`, one service hosting many players, statelessness and `previousAttempt`, and private addresses, so that I can write a player in any language.
16. As a contributor, I want system tests that prove a misbehaving player forfeits, a player replying later is heard, and a private address is refused across the real services, so that the gateway's behaviour holds end to end.

## Decisions

- [Version the player protocol by major version, declared when a player is registered](../../../docs/adr/0075-version-the-player-protocol-by-major-declared-at-registration.md): the major defaults to `1`. Registration refuses any other major with a `400`, because the gateway can only send major `1`; a new major lifts that.
- [Sign requests to players with Standard Webhooks, keyed by one player secret](../../../docs/adr/0078-sign-requests-to-players-with-standard-webhooks.md): the runner generates the secret at registration in Standard Webhooks' format, stores it readable, redacts it from logs, and returns it again only to the gateway's player lookup.
- [Guard deliveries to players against SSRF when the connection is made](../../../docs/adr/0077-guard-player-deliveries-against-ssrf-at-connect-time.md): the operator's extra private hosts or CIDRs are a gateway environment variable, as [Write the operator config in JSONC](../../../docs/adr/0079-write-the-operator-config-in-jsonc.md) says.
- [Classify each player response as an action, a retry or an invalid response](../../../docs/adr/0076-classify-player-responses-as-action-retry-or-invalid.md): a refused address is an invalid response; a `202` now waits for a submission rather than only for the timeout.
- [Ignore trace context from players](../../../docs/adr/0044-ignore-trace-context-from-players.md): applies to the submit-action endpoint.
- [Show replays from the game's own page on a separate origin](../../../docs/adr/0006-show-replays-from-game-pages-on-a-separate-origin.md): the decision log is the fallback view of a finished match, and is shown only once the match has finished.
- [Keep the services' own APIs unversioned](../../../docs/adr/0037-keep-the-services-own-apis-unversioned.md): player registration is part of the runner's own API; submit-action is under the player protocol's `/player-protocol/v1/`.

Decisions below the ADR bar:

- **A player plays one game**, chosen at registration, so the runner offers a tournament only players of its game, and a player of the wrong game can't be entered.
- **The player API is register, list, get and rotate.** Editing and deleting wait: deleting a player entered in a running tournament overlaps [withdrawing entrants](../../ideas/let-owners-withdraw-entrants.md).
- **Rotation takes effect at once**, with no grace period signing with both secrets. A grace period means more state, for little gain while every player is new.
- **URLs aren't checked at registration.** The guard checks every address when it connects, which is the only check that holds against DNS changes.
- **The runner guards the decision log.** The web frontend calls only the runner, and the gateway doesn't know whether a match has finished, so the runner checks that the match has finished, then fetches the log from the gateway's internal query.
- **The decision log holds**, for each decision request: the envelope sent, every delivery attempt (its time, status, latency and error), the response body capped at 64 KiB, any reply-later submission, and the decision outcome sent to the game. It never holds headers. It is kept indefinitely for now.
- **Submit-action** takes the request ID and the action, with the player secret as a bearer token. It is the only gateway endpoint meant to be reachable by players. It is only for a request the player answered with `202`.
- **The guard is a small module in the gateway**, or in the shared runtime if a second service needs it; that is settled when the work is planned.

## Testing

Three boundaries prove the feature:

- **The tournament runner's and the player gateway's HTTP APIs**, in-process, with players faked by MSW from the player protocol package's schemas. Detailed behaviour is proven here: registering, listing, viewing and rotating players; refusing a major other than `1`; entering a user's player, and refusing one of another game; the player lookup returning a registered player's URL and secret; each status of submit-action; a player's `traceparent` on submit-action not becoming a span's parent; the decision log's contents; the runner answering `404` for a running match's decision log; and a logged decision containing no match token, player secret or `webhook-signature`.
- **The guard's own tests**, because MSW intercepts requests before undici connects: a real server on `127.0.0.1` refused, then allowed through an allowlist entry; IP-literal URLs; IPv4-mapped IPv6 addresses; a stubbed resolver returning a private address for a public-looking name; and a house agent's entry exempt while a user's player at the same URL is refused.
- **System tests**, following the [system test pattern](../../../docs/patterns/system-test.md), which gain stub players:
  1. a registered stub player plays a match, and its requests' signatures verify;
  2. a stub that always sends an invalid action is re-requested with feedback until its error budget runs out, then forfeits;
  3. a stub that never answers times out and forfeits;
  4. a stub replies later through submit-action, and its action counts;
  5. a submit-action after the request has closed gets a `409`;
  6. a stub on a private address that isn't allowlisted is refused and forfeits (for example, `127.0.0.1` allowlisted and `127.0.0.2` not).

## Known gaps

- **The gateway's internal endpoints are unauthenticated:** the runner's player lookup and the gateway's decision log query, protected only by the private network. Users, ownership and auth close this.
- **No limits on deliveries** per player or per host. [An idea](../../ideas/limit-deliveries-per-player-and-host.md) covers it.
- **No egress proxy:** the guard is the only defence against requests to internal addresses. An egress proxy is the stronger defence before a public installation.

## Out of scope

- **Editing and deleting players**, and a grace period when rotating a secret.
- **Notifying players** that a match has ended or been cancelled, or withdrawing a pending decision request. These can be added within the major.
- **A conformance check for players:** house agents are the reference implementations, and a one-match tournament is the practical check.
- **How submit-action is exposed to the internet:** services run on the host locally, with no reverse proxy, so exposing the gateway's one public endpoint is part of packaging and release.
- **Ownership checks:** the fixed local user owns every player until real users arrive.
- **Match errors and the tournament lifecycle:** the spec that follows this one.
