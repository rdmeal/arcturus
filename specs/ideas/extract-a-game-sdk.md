---
type: idea
summary: Extract a TypeScript game SDK, and perhaps a template for new games, from the core games once a second one exists, so authors don't each rebuild the match loop, re-requests against the error budget, default-or-forfeit handling and idempotent callbacks.
scopes: [arcturus]
raised-in: discussion of the game protocol
---

# TypeScript game authors start from an SDK, not from the bare protocol

## The problem

Every game service implements its own match loop, deadlines, resolution of simultaneous decisions and redaction of history ([Give game services ownership of their match state](../../docs/adr/0002-give-game-services-ownership-of-match-state.md)). It also implements re-requests with feedback until the error budget runs out, the choice between a default action and a forfeit on a player failure ([Let the game decide what a player failure means](../../docs/adr/0059-let-the-game-decide-what-a-player-failure-means.md)), idempotent start, cancel and callback handling, and retries of decision requests until the deadline. Much of that is the same in every game, and each author rebuilding it is where protocol mistakes creep in.

## What we know

- [Extend Arcturus only through published protocols](../../docs/adr/0004-extend-arcturus-through-published-protocols.md) makes SDKs a convenience, never a requirement, and left whether to publish them as a follow-on.
- Designing an SDK before any game exists would mean guessing which parts are common. Rock-paper-scissors, the first core game, will show what it is; a second game confirms it.
- The reassessment proposed a `game-sdk` package and a `create-arcturus-game` template that scaffolds a new game, for this repo and for outside authors.
- Core games may use `@arcturus/service-runtime` for service plumbing, so an outside TypeScript author has a rougher path than a core game unless that, or an SDK, is published too.

## What needs settling

- Which parts belong in the SDK, once two games exist to compare.
- Whether it builds on `@arcturus/service-runtime`, which would then have to be published, or stands alone.
- Whether a template is worth it beyond the SDK, and how both are published (packaging and release).
