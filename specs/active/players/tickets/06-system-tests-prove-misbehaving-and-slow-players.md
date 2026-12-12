---
type: ticket
status: ready
blocked-by: ["01", "03", "05"]
scopes: [arcturus]
---

# 06: System tests prove misbehaving and slow players across the services

Part of [the spec](../spec.md); delivers user story 16.

## What to build

The real services together handle players that fail, reply late or sit on a private address.

The system test harness gains stub players, as the system test pattern describes: each test starts its own on `127.0.0.1`, port 0, registers it through the runner's API, and controls how it answers. The stack's gateway allows `127.0.0.1`. The six cases:

1. a registered stub player plays a match, and its requests' signatures verify;
2. a stub that always sends an invalid action is re-requested with feedback until its error budget runs out, then forfeits;
3. a stub that never answers times out and forfeits;
4. a stub replies later through submit-action, and its action counts;
5. a submit-action after the request has closed gets a `409`;
6. a stub on a private address that isn't allowlisted (such as `127.0.0.2`) is refused and forfeits.

## Acceptance criteria

- [ ] Each of the six cases passes in the system test job.
- [ ] Each case creates its own tournament and players, and asserts only on them.
- [ ] The system test pattern's exemplar names a stub player helper beside the harness.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- The [system test pattern](../../../../docs/patterns/system-test.md), rules 11 and 13.
- A second loopback address works on Linux, which CI runs; planning checks what a contributor on another OS needs.
