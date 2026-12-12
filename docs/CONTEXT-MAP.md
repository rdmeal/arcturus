---
type: context-map
---

# Context Map

The scopes of the Arcturus repo. Each scope can have its own glossary (`docs/GLOSSARY.md`) and ADRs (`docs/adr/`) inside its folder. Documents go in the narrowest scope that owns them.

## Scopes

| ID                    | Scope               | Path                         | Covers                                                                                        |
| --------------------- | ------------------- | ---------------------------- | --------------------------------------------------------------------------------------------- |
| `arcturus`            | Arcturus-wide       | `/`                          | The platform as a whole, the protocols between services, and the repo's tooling               |
| `tournament-runner`   | Tournament runner   | `services/tournament-runner` | Tournaments, their stages, matches and standings, tournament formats, and the player registry |
| `player-gateway`      | Player gateway      | `services/player-gateway`    | Delivering decision requests to players, decision outcomes, and the decision log              |
| `rock-paper-scissors` | Rock-paper-scissors | `games/rock-paper-scissors`  | The rock-paper-scissors game service and its core agents                                      |
