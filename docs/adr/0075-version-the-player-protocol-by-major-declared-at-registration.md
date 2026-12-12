---
type: adr
status: accepted
date: 2026-12-12
summary: The player protocol carries a major version from its first publication, like the game protocol, but because the player gateway is the client, each player's major is declared when it is registered and sent in every decision request, and the endpoints players call sit under /player-protocol/v1/.
tags: [architecture, player-protocol]
---

# Version the player protocol by major version, declared when a player is registered

## Context

The player protocol is a public contract ([Extend Arcturus only through published protocols](./0004-extend-arcturus-through-published-protocols.md)), implemented by players in other repositories and other languages. Retrofitting a version once outside authors implement it is the expensive direction. That is why the game protocol is versioned from its first publication ([Version the game protocol by major version from its first publication](./0065-version-the-game-protocol-by-major-version.md)).

The direction of the calls is different here. The tournament runner learns a game's major by calling the game's manifest before it starts a match. For players, the player gateway is the client: it sends each decision request to the player's registered endpoint, and has to know which major's request to send before it calls. Players are registered by users at runtime ([Co-host game services and register players at runtime](./0005-co-host-game-services-and-register-players-at-runtime.md)), so registration is the one moment the platform always hears from a player's owner first.

A player can also call the gateway: one that replies later submits its action to a gateway endpoint.

## Decision

We will version the player protocol from its first publication, by major version only, as for the game protocol.

- **The major a player implements is declared when it is registered**, and stored with the player. The gateway sends that major's decision request. While only one major exists, the web frontend may hide the field and default it to `1`.
- **Every decision request carries `protocolVersion`**, so a player can check what it received.
- **Changes within a major are additive only.** Receivers ignore fields they don't know, and new fields are optional or have defaults. Anything else is a new major.
- **Endpoints that players call carry the major in their path**, under `/player-protocol/v1/`, which also keeps them apart from the gateway's own unversioned API ([Keep the services' own APIs unversioned](./0037-keep-the-services-own-apis-unversioned.md)).

## Consequences

- A future breaking change can be made as a new major. The gateway then sends each player the major its owner declared, and serves both majors' endpoints, while players move across at their own pace.
- Players need no extra endpoint for the platform to discover their version.
- The declared major is only as good as the owner's word. A player registered with the wrong major gets requests it can't read, fails them, and forfeits. Its owner sees why in the decision log.
- A player that changes major needs its owner to update the registration.
- Contributors must judge, for every protocol change, whether it is additive, as for the game protocol.

## Alternatives considered

- **A manifest endpoint on every player**, as games have: the gateway could discover the major itself, but every player author would implement and host one more endpoint, for information the owner can simply state.
- **No declaration, the gateway always sending its newest major:** players would reject a major they don't support with a `4xx`, so every player would break on every new major.
