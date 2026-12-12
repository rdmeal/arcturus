---
type: idea
summary: Ship a conformance check that plays the platform's side of the game protocol against a running game service, so authors in any language can tell their game works before an operator deploys it, and CI can hold every core game to the protocol.
scopes: [arcturus]
raised-in: discussion of the game protocol
---

# Game authors can check their game service conforms to the game protocol

## The problem

The game protocol is the only way to add a game ([Extend Arcturus only through published protocols](../../docs/adr/0004-extend-arcturus-through-published-protocols.md)), and authors may write games in any language. Without a check they can run, an author finds out their game breaks a protocol rule only when a tournament fails on a real installation, usually as a match error that pauses it ([Pause a tournament on a match error](../../docs/adr/0060-pause-a-tournament-on-a-match-error.md)). Core games have the same gap: nothing would catch one drifting from the protocol.

## What we know

- The check would play the platform's side against a running game service:
  - fetch and validate the game manifest;
  - start matches with fake players, including ones that time out, send invalid actions or fail outright;
  - check the decision requests sent to the player gateway and how the game handles the gateway's callbacks;
  - check idempotency (start match repeated, callbacks delivered twice), cancelling a match, and the result, including the forfeit rule ([Report every match result as a placement per seat](../../docs/adr/0058-report-match-results-as-placements-per-seat.md));
  - check that the replay page returns 404 for an unfinished match ([Show replays from the game's own page on a separate origin](../../docs/adr/0006-show-replays-from-game-pages-on-a-separate-origin.md)).
- It could be an npm CLI, and later perhaps a Docker image, so authors in other languages need no Node setup.
- CI could run it against every core game.
- A schema-driven tool such as Schemathesis, pointed at the committed OpenAPI document, could be a cheap first step: it checks single calls against the spec in any language, though not behaviour across calls.
- Inside the repo, behaviour across calls is covered by end-to-end tests of the main cases; this check is for authors' games.
- Deliberately left out of implementation while the game protocol is first built.

## What needs settling

- Which checks come first, and how a check tells a protocol violation apart from a game rule it can't know (fake players can't play legal actions without knowing the game, beyond `legalActions` when a game sends them).
- How it's packaged and published, which depends on the packaging and release decisions.
- Whether core games run it in CI from the start, or only once the protocol has settled.
