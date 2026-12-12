---
type: ticket
status: ready
blocked-by: ["02", "03", "04", "05", "06"]
scopes: [arcturus]
---

# 07: System tests prove match errors and cancelling across the services

Part of [the spec](../spec.md); delivers user story 12.

## What to build

The real services together handle a game service that fails, and an owner who cancels.

The system test harness gains the stub game the system test pattern describes: one stub game service in the stack's operator config, started with the stack, whose manifest has a `behaviour` game option that each test sets when it creates its tournament. It reports results directly, without sending decision requests. The five cases:

1. start match answers `422`: the tournament pauses; retrying after the stub game recovers completes it, with a new match ID;
2. voiding the errored match completes the tournament without it;
3. polling a started match gets `404`: a match error;
4. the maximum match duration passes: the stub game receives cancel match, and the match is a match error;
5. cancelling a running tournament sends cancel match for its running matches, and the standings so far stay visible.

## Acceptance criteria

- [ ] Each of the five cases passes in the system test job.
- [ ] Each case creates its own tournament and asserts only on it.
- [ ] The stub game's behaviours are chosen only through its game option.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- The [system test pattern](../../../../docs/patterns/system-test.md), rules 12 and 13.
- How a test lets the stub game "recover" for case 1 (for example, a behaviour that fails the first start match only) is settled when this ticket is planned.
