---
type: adr
status: accepted
date: 2026-12-09
summary: Game options and match settings are set on the tournament, and any stage may override any single key; the tournament runner fills in missing values from one chain of defaults when a tournament is created or updated and stores them complete, so every stored value has one meaning in every status and every client gets the same defaults.
tags: [architecture, game-protocol]
---

# Store tournament settings complete, with per-stage overrides

## Context

A tournament has three kinds of setting:

- **game options**, defined by the game in its manifest, such as the number of rounds in a match, each with a required default. The platform passes their values to the game without understanding them;
- **match settings**, defined by the platform for every match, such as the decision deadline, the error budget and the maximum match duration;
- **format options**, such as the number of seats in each match or the points for a win.

A tournament can have several stages (see [Run each tournament as a sequence of stages](./0061-run-each-tournament-as-a-sequence-of-stages.md)), and a stage may want different values: a final may play more rounds, or allow longer deadlines. Format options belong to a stage anyway, since each stage has its own format.

The right defaults come from several places. Only the game knows how long its matches run, the operator may want installation-wide defaults, and the platform needs a value of last resort. Someone has to combine them. If the web frontend did, every other client (tests, scripts, a future CLI) would have to repeat the logic or send every value, and the operator's defaults would have to be exposed to the browser.

A tournament can sit in draft for days before it starts, while the game's defaults or the operator's config change. Keeping defaults live until the start would mean storing only the values the owner chose while in draft, plus a resolved copy from the start. What a stored setting meant would then depend on the tournament's status, and every reader would branch on it. It wouldn't make the values safe either: a value the owner chose can be made invalid by a game change just as a default can, so settings are validated again at the start in any case.

## Decision

We will set game options and match settings on the tournament, let each stage override any single key, and have the tournament runner fill in defaults and store complete values.

- **Where settings live:** game options and match settings belong to the tournament, and each stage may override any key. Format options belong to the stage alone. A match uses the tournament's values merged with its stage's overrides.
- **The API fills in defaults.** Creating or updating a tournament takes only the values the owner chose. The tournament runner fills in the rest, taking the first value it finds:
  - for a match setting: the stage override, the tournament's value, the game manifest's suggested default, the operator config's default, then a value built into the platform;
  - for a game option: the stage override, the tournament's value, then the default in the game's manifest.
- **A query returns the defaults for a game**, with where each came from, so the setup form can show the owner what they'll get.
- **Values are stored complete when written:** every key, with the game's version from its manifest. Stages store only their overrides. A draft edit overwrites the stored value.
- **Starting a tournament validates** every stage's settings against the game's current manifest, and refuses to start, leaving the tournament in draft, if any value is invalid.

## Consequences

- Every stored setting means the same thing in every status, and there is one way to read a match's settings.
- The default chain exists once, in the tournament runner, and every client gets the same values.
- Later changes to a game's defaults or the operator's config don't affect existing tournaments. A draft started long after it was created uses the defaults shown when its owner last saved it.
- Whether a value was chosen or defaulted isn't stored. The form can still compare with the current defaults if that is ever needed.
- A game that adds an option after a tournament was created receives no value for it. The game protocol session makes games apply their own default for a missing option key.
- A game changed while a tournament is running can still reject its remaining matches, which is a match error (see [Pause a tournament on a match error](./0060-pause-a-tournament-on-a-match-error.md)). How games version their options is left to the game protocol session.

## Alternatives considered

- **The web frontend fills in defaults and the API requires every value:** every other client would repeat the chain or send every value, the operator's defaults would reach the browser, and older clients would leave out options a game adds.
- **Storing only the owner's choices in draft, and resolving and freezing values at the start:** defaults stay current until the start, but stored settings change meaning with the tournament's status, resolved copies are empty until the start, and starting gains another step that can fail. It doesn't avoid validating at the start either, because chosen values can become invalid too.
- **Match settings per tournament only:** a final couldn't play more rounds or allow longer deadlines than earlier stages.
