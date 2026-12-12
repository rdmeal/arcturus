---
type: adr
status: accepted
date: 2026-12-12
summary: The game protocol carries a major version from its first publication, declared in each game's manifest, with only additive changes inside a major and the platform-side endpoints games call under /game-protocol/v1/, because retrofitting a version once outside authors implement the contract is the expensive direction.
tags: [architecture, game-protocol]
---

# Version the game protocol by major version from its first publication

## Context

The game protocol is a public contract ([Extend Arcturus only through published protocols](./0004-extend-arcturus-through-published-protocols.md)), and that ADR noted that changing it needs versioning, even while every consumer is in this repository. The services' own APIs are deliberately unversioned ([Keep the services' own APIs unversioned](./0037-keep-the-services-own-apis-unversioned.md)), because every caller ships with them. Game services from other repositories don't: an operator may run a game built against an older protocol beside a newer platform.

Adding a version to a contract that outside authors already implement is the expensive direction, for the same reason that translations were set up from the start ([Set up translations from the start](./0015-set-up-translations-from-the-start.md)). While only core games exist, a version costs almost nothing.

Calls go both ways. The tournament runner calls each game service, and each game service calls the player gateway. A game implements one version of the protocol. During a transition, the platform may have to serve games on two versions at once.

## Decision

We will version the game protocol from its first publication, by major version only.

- **Each game's manifest declares the major version it implements**, as `protocolVersion: 1`. The manifest's path never changes between majors, so the runner can always find out which major a game speaks.
- **Changes within a major are additive only.** Receivers ignore fields they don't know, and new fields are optional or have defaults. Anything else is a new major.
- **The tournament runner refuses a game whose major it doesn't support**, and marks it unavailable.
- **Platform-side endpoints that games call carry the major in their path**, under `/game-protocol/v1/`. The `/game-protocol/` part also keeps them apart from the gateway's own unversioned API.
- **Game-side endpoints carry no version**, since a game implements only one major.

## Consequences

- A future breaking change can be made as a new major, served beside the old one (with Hono's `basePath`), while games move across at their own pace.
- The version a game speaks is visible in its manifest, and the version of every call it makes is visible in the path, in logs and traces.
- Contributors must judge, for every protocol change, whether it is additive. Renaming a field, narrowing an accepted value or making something required is a new major.
- Supporting two majors at once is real work in the platform. It is only worth doing when a breaking change is unavoidable.
- How protocol versions relate to the versions of published packages is left to the packaging and release decisions.

## Alternatives considered

- **No version until a breaking change is needed:** cheapest now, but the first breaking change would then have to retrofit a version into games that never declared one.
- **A version header on every request:** invisible in URLs and logs, and easy for an author to forget.
- **The major in the match token, read by the gateway:** ties versioning to authentication, and doesn't help any future endpoint that isn't part of a match.
