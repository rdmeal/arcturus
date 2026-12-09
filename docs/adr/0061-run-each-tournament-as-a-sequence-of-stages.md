---
type: adr
status: accepted
date: 2026-12-09
summary: A tournament has one or more stages, each with its own tournament format, format options, matches and standings, even while only single-stage tournaments are offered, so a group stage followed by a knockout needs no data migration later.
tags: [architecture, data-ownership]
---

# Run each tournament as a sequence of stages

## Context

Round robin is the first tournament format, with single elimination next. Later formats include Swiss and a group stage followed by a knockout, which is two formats in a row: the second stage's entrants come from the first stage's standings.

If the tournament runner's data model puts the format on the tournament, then matches and standings belong to the tournament. Adding a second stage later would mean moving every existing tournament's matches and standings under a new level, in a forward-only migration (see [Migrate databases with Graphile Migrate](./0013-migrate-databases-with-graphile-migrate.md)). Tournament platforms such as Challonge and start.gg model a tournament as a set of stages from the start.

## Decision

We will model a tournament as **one or more stages**, in order. Each stage has its own tournament format, format options, matches and standings. At first, the UI and API offer only single-stage tournaments.

## Consequences

- A group stage followed by a knockout, or any other mixed format, adds stages without changing how existing tournaments are stored.
- Format options belong to the stage, since each stage has its own format.
- There is one more table and one more level to join through, and "stage" is in the model before users see it.
- How entrants move from one stage to the next is decided when the first mixed format is built.

## Alternatives considered

- **The format directly on the tournament:** one level fewer now, but a data migration of tournaments, matches and standings when mixed formats arrive.
