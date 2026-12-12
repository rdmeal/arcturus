---
type: idea
summary: Cap the player gateway's deliveries in flight per player and per host, so slow players can't make others time out and a public installation can't be used to flood a third party's URL.
scopes: [arcturus]
raised-in: discussion of the player protocol
---

# Deliveries to players are limited per player and per host

## The problem

The player gateway has no delivery limits. The only cap is graphile-worker's `concurrency`, shared by every player. Each delivery attempt to a player that replies now can hold a slot for the whole delivery attempt timeout, so a few slow or dead players can fill every slot. Other players' decision requests then queue behind them and lose time from their deadlines, or time out, through no fault of their own.

On a public installation there is also an abuse case. A user can register a third party's URL as a player and run large tournaments against it, and the gateway sends that victim a stream of requests. SSRF blocking doesn't help, because the victim is public.

The walking skeleton accepts both: it is development-only, its players are house agents, and it sets the worker's concurrency well above what a development tournament needs. This should be settled before any public installation.

## What we know

- **A per-player cap on requests in flight**, for example 4, with further requests queued for that player alone. One player's slowness then costs only that player, and the queue time coming out of its own deadline is fair.
- **A per-host cap**, so a service hosting many players, or a third party's server, isn't flooded. It must be high enough not to throttle a busy shared service as if it were one player.
- **A rate limit per user or tournament** could also address the abuse case.
- Builds on [Deliver decision requests through a player gateway](../../docs/adr/0003-deliver-decision-requests-through-a-player-gateway.md) and [Run background jobs with graphile-worker](../../docs/adr/0012-run-background-jobs-with-graphile-worker.md). graphile-worker's named job queues run one job at a time, which would make a per-player queue a cap of 1. A higher cap needs its own mechanism, such as a count kept in the database.
- A related gap: [let owners withdraw entrants](./let-owners-withdraw-entrants.md), which also has to land before public or human-player use.

## What needs settling

- The default caps, and whether the operator config sets them.
- How a cap is enforced with graphile-worker.
- Whether the abuse case also needs a rate limit per user or tournament.
- Whether a host is a hostname or a resolved address.
