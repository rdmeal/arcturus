---
type: glossary
---

# Arcturus

The language shared across the whole of Arcturus: the platform, the protocols between services, and what every game and player has in common. Each scope listed in [CONTEXT-MAP.md](./CONTEXT-MAP.md) may add its own terms in its own glossary.

## Language

### Arcturus and its parts

**Arcturus**:
The whole project: the platform, the core games and agents, and the protocols that let others add their own.

**Platform**:
The game-independent part of Arcturus: the tournament runner, the player gateway and the web frontend.
_Avoid_: core (for the platform)

**Tournament runner**:
The platform service that owns users, tournaments and the player registry, starts matches on game services, and is the only API the web frontend calls.

**Player gateway**:
The platform service that delivers decision requests to players and returns their actions to game services. It is the only part of Arcturus that contacts players.
_Avoid_: agent gateway

**Game service**:
The service that implements one game: it holds the state of each match, sends decision requests, and validates actions.
_Avoid_: game runner

**Game manifest**:
A game service's description of itself, which the platform fetches from it: the game protocol version it implements, its name, its allowed player counts, what its results contain, its game options and its replay page. The operator config says where a game is; the manifest says what it is.
_Avoid_: game config

**Operator config**:
An installation's configuration, owned by the operator: each game service's ID and where to reach it, the house agents, and the default match settings. Not to be confused with **Game manifest**: the operator config says where a game is, the manifest what it is.

**Match token**:
A credential the tournament runner signs for one match and gives to the game service. It tells the player gateway which seats the game may address, and where to deliver what comes back.

**Core game** / **Core agent**:
A game service or agent maintained in the Arcturus repository and shipped with it. Being core says where the code comes from, not how it behaves: the platform treats core and other games and players identically. Not to be confused with **House agent**: an operator may make a core agent a house agent, but needn't.

**Game protocol**:
The published HTTP contract between a game service and the platform: how matches are started, how decision requests are sent through the player gateway, and how results are reported. Any service that implements it is a game service, whichever repository it comes from.

**Game contract**:
The part of a game's interface that is specific to it: its decisions, the shapes of the state, history and actions in its decision requests, and what its game options and seats mean. Each game documents its own. Not to be confused with **Game protocol**, which is the same for every game, or with **Game rules**, which it expresses.
_Avoid_: game API

**Game rules**:
How a game is played, in human terms: what players choose, how a match is won, scored and tied, and what happens when a player fails. Each game documents its own. Its **game contract** expresses them as decision requests and actions.

**Player protocol**:
The published HTTP contract between the player gateway and players: how decision requests are delivered and actions returned. Anything that implements it can be registered as a player.

### Play

**Game**:
A set of rules that Arcturus can run tournaments of, such as rock-paper-scissors or poker. One play-through of a game is a match, not a game.
_Avoid_: game type, ruleset

**Match**:
One play-through of a game between players, always part of a tournament. The lowest level the platform knows about: everything inside a match (rounds, turns, hands) belongs to the game.

**Tournament**:
A competition in one game, run as one or more stages of matches between entrants, that produces standings. A quick one-off test is a tournament with a single match.

**Entrant**:
A player's entry in one tournament. Not to be confused with **Player**: the same player may enter many tournaments, and may enter one tournament more than once, so that it can play itself.

**Seat**:
A position in one match, such as the first or second, occupied by an entrant. The same player can occupy two seats in a match, for example when a house agent plays itself.
_Avoid_: player 1, player 2 (for a position)

**Stage**:
One part of a tournament, run in a single tournament format with its own matches and standings. A group stage followed by a knockout is two stages; most tournaments have one.

**Tournament format**:
The rules for which entrants meet in a stage's matches, and in what order, and how their results become standings, such as round robin or single elimination. A platform concept: games don't know which formats they're played in.
_Avoid_: tournament type

**Game option**:
A setting a game defines in its manifest for tournaments to choose, such as the number of rounds in a match. The platform passes its value to the game without understanding it. Not to be confused with **Match setting**.

**Match setting**:
A setting the platform defines for every match, whatever the game, such as the decision deadline or the error budget.

**Decision deadline**:
The time a player has to answer one decision request, the player gateway's retries included. A match setting.

**Error budget**:
How many invalid responses a player may give in one match before that is a player failure: actions the game rejects as illegal, and replies the player gateway rejects as malformed. A match setting, counted by the game service.

**Maximum match duration**:
How long a match may run before the tournament runner ends it as a match error. A match setting, and the platform's backstop against a game that never finishes.

**Format option**:
A setting of a stage's tournament format, such as the number of seats in each match or the points for a win.

**Result**:
What a match produces when it completes: a placement for each seat, where seats that tie share a placement, with an optional score for each seat. A seat may be marked as forfeited. Not to be confused with **Standings**.
_Avoid_: outcome (for a match's result)

**Standings**:
The ranking of a stage's or tournament's entrants, combined from their match results by the tournament format.
_Avoid_: leaderboard, ranking (for a tournament's)

**Forfeit**:
A seat losing a match because its player failed, rather than by play. A forfeited seat is marked in the result and counts in the standings.

**Player failure**:
A player timing out or using up its error budget in a match. The player is at fault, and the game decides what follows: a default action, or ending the match with that seat forfeited. Not to be confused with **Match error**.

**Default action**:
An action a game plays for a seat whose player failed, so that the match can carry on, such as folding in poker.

**Match error**:
A match failing to complete for a reason no player is at fault for, such as a game service that is unreachable, rejects the match or crashes. It produces no result and never counts in the standings.

**Decision request**:
A request from a game service, sent through the player gateway, for the player in one seat to make one choice. It carries that seat's view of the state and the history, and a deadline. A turn that takes several steps is several decision requests.

**Action**:
What a player returns in answer to a decision request, such as the card it plays. Its meaning is defined by the game, and the game service decides whether it is legal.
_Avoid_: move

**Delivery attempt**:
One try by the player gateway to deliver a decision request to a player. A decision request can take several delivery attempts before the player answers or the deadline passes. Not to be confused with a decision request's attempt number, which counts the decision requests a game has sent for the same choice after invalid responses.

**Reply later**:
A player answering a decision request only with an acknowledgement, then submitting its action to the player gateway before the deadline. It suits human players and slow agents; a player that answers with its action straight away needs no special term.

**Decision outcome**:
What the player gateway sends back to the game service for one decision request: an action, a timeout, or a response the gateway rejected as malformed. Not to be confused with **Result**.

**Decision log**:
The player gateway's stored record of every decision request it sent and every response it received, shown to users as the fallback view of a finished match. It is domain data, not to be confused with a service's logs.
_Avoid_: gateway logs

**Replay page**:
A page a game service may serve that shows one finished match, embedded by the web frontend from a separate origin. Without one, the frontend falls back to the decision log.

### Players

**Player**:
A decision-maker registered with Arcturus to take part in matches, reached at its own endpoint, that plays one game. Either an agent or a human player. A player is an endpoint, not a service: one service can host many players, for one game or several.

**Player secret**:
A secret the tournament runner issues for one player when it is registered. The player gateway signs every decision request to that player with it, and the player presents it when it replies later.

**Agent**:
A player whose decisions are made by software, from fixed rules to LLMs. Not to be confused with the coding agents used to build Arcturus.
_Avoid_: bot

**Human player**:
A player whose decisions are made by a person, through a UI that relays each decision request to them.
_Avoid_: human client

**House agent**:
An agent the operator makes available to every user, configured with the installation rather than registered by a user. Wherever its code comes from, it is a player like any other in matches.
_Avoid_: built-in player, default agent

### People

**User**:
A role: a person with an account, who owns tournaments and players. The person behind a human player need not be a user.

**Operator**:
A role: whoever deploys and configures an Arcturus installation. On a self-hosted installation the operator is often also its only user.

**Contributor**:
A role: anyone who changes the Arcturus repository, the maintainer included. Not to be confused with **Author**, who works in their own repository.
_Avoid_: developer (ambiguous between contributor and author)

**Author**:
A role: someone who writes a game service or a player in their own repository, against the game protocol or player protocol. Say **game author** or **player author** when it matters which.
_Avoid_: plugin developer, third-party developer
