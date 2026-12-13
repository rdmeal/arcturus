---
type: adr
status: accepted
date: 2026-12-13
summary: The tournament runner stores the last valid manifest of each game in its own database, keyed by the operator's game ID and never overwritten by a failed, invalid or unsupported fetch, so later work such as validating match results has a manifest to use while a game is down or misbehaving, and after a restart.
tags: [backend, database, game-protocol]
---

# Store each game's last good manifest

## Context

The tournament runner learns what a game is from its game manifest, which it fetches from the game service. It identifies each game by the ID the operator gives it in the operator config, not by anything in the manifest ([Identify each game by an ID from the operator config](../../../../docs/adr/0069-identify-each-game-by-an-id-from-the-operator-config.md)). When the runner lists games, it fetches each manifest again, with a short in-memory cache, and lists a game as unavailable when the fetch fails, the manifest is invalid, or it declares a protocol major the runner doesn't support.

Some of the runner's work needs a manifest even when the game can't give one right now. The walking skeleton validates each match result against the game's stored manifest (whether results can tie, whether they carry scores). A game service can be unreachable, restarting or briefly misbehaving while its matches are still being polled, and the runner itself can restart at any time. Creating and starting a tournament, by contrast, check the game's current manifest.

## Decision

We will store the last good manifest of each game in the runner's database, in a table keyed by the game's ID from the operator config, with the time it was fetched.

- A manifest is stored only when its fetch succeeded, it declares the protocol major the runner supports, and it passes the game protocol's schema. A failed fetch, an invalid manifest or an unsupported major leaves the stored copy as it was.
- Whether a game is available depends only on its last fetch. A game with a stored manifest whose latest fetch failed is listed as unavailable; the stored copy only supplies its name and description, and serves the work that needs a manifest while the game can't give one.

## Consequences

- Validating a match result never depends on the game answering at that moment, and a runner restart loses nothing.
- The runner has a table and a migration for manifests, and writes to it after every good fetch that isn't served from the cache.
- The stored copy can lag the game's live manifest until the next good fetch, so code that reads it must accept a manifest that may be slightly out of date.
- If the operator changes a game's ID, the row under the old ID is left behind. It is harmless, and only the operator can cause it.
- Which other checks may fall back to the stored copy when a game is unreachable, such as validating a tournament at create or start, is still open. Each is decided where it is needed.

## Alternatives considered

- **Keeping the last good manifest only in memory, beside the fetch cache:** no table, but the copy is lost on every restart, which is just when a game may also be down, and every runner instance would hold its own copy.
