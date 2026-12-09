---
type: idea
summary: Let a tournament's owner withdraw an entrant mid-tournament, and possibly withdraw one automatically after repeated player failures, so a dead endpoint doesn't make every remaining match wait out its deadline.
scopes: [arcturus]
raised-in: discussion of tournament formats and player failures
---

# An entrant whose player has died can be withdrawn

## The problem

An entrant whose endpoint has died still has every remaining match started, and each one waits out the decision deadline (with the gateway's retries) before the player failure ends it. In a 50-entrant round robin that's 49 slow forfeits. With agent-scale deadlines (about 30 seconds) it's an annoyance; in a human league with 24-hour deadlines it holds the tournament up for days. Today the owner's only remedy is cancelling the tournament. Accepted for the walking skeleton, but this should be settled before human players or long deadlines are built.

## What we know

- **Manual withdrawal:** the owner withdraws an entrant. Its unplayed matches are recorded as forfeits without being played, and its played results stand. That's standard league practice; some leagues instead expunge a withdrawn entrant's results.
- **Automatic withdrawal:** after N consecutive player failures, the entrant is withdrawn without the owner noticing. It would be a tournament setting.
- A forfeit is placed last and scored as a loss by every format, so recording unplayed matches as forfeits needs no new result shape (see **Forfeit** and **Player failure** in the [glossary](../../docs/GLOSSARY.md)).
- Withdrawal interacts with formats: in elimination, a withdrawn entrant's next opponent advances; in Swiss, the entrant stops being paired.

## What needs settling

- Whether a withdrawn entrant's played results stand or are expunged, and whether that's a choice.
- For automatic withdrawal: whether a timeout and a used-up error budget count the same, what N is and whether it's per tournament, and whether "consecutive" resets on a completed match.
- Whether a withdrawn entrant can be reinstated.
- How each tournament format treats a withdrawn entrant's remaining matches.
