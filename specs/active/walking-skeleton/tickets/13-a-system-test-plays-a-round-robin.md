---
type: ticket
status: ready
blocked-by: ["08", "10", "12"]
scopes: [arcturus]
---

# 13: A system test plays a round robin across the real services

Part of [the spec](../spec.md); delivers user story 17.

## What to build

A contributor runs one command that starts the tournament runner, the player gateway, the rock-paper-scissors game service and its agents service, and plays a whole tournament through them.

- **The system test package** has the harness the system test pattern describes: the services started once per run from their real start commands, against one Postgres container with a database each, with reserved ports and each other's URLs, its own operator config with short match settings, and each service's output in a log file. Stub players and the stub game wait for the specs that need them.
- **It runs with its own command**, and in its own CI job behind the quality gate.
- **One case:** a round robin between the four house agents, created and started through the runner's API, completes, and its standings rank every entrant.
- **One decision is traced by hand** in local Grafana, from the game service through the gateway to a house agent and back.

## Acceptance criteria

- [ ] The system test command starts every service, plays the round robin to completion, and stops every service, leaving each one's log in the logs folder.
- [ ] The run fails, naming the service and its log, when a service exits or never becomes ready.
- [ ] The case passes in the new CI job, which the quality gate requires.
- [ ] The system test pattern's exemplar names the harness and the case.
- [ ] The ticket's pull request records the hand check of one decision's trace in Grafana.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Test the services together with system tests run as child processes](../../../../docs/adr/0080-test-the-services-together-with-system-tests.md), the [system test pattern](../../../../docs/patterns/system-test.md) and [Gate pull requests on one quality-gate job after parallel checks](../../../../docs/adr/0045-gate-pull-requests-on-one-quality-gate-job.md).
- Planning settles the spec's open question: how a system test calls the runner's own API.
- Add the system test package to the codebase guide, and its command to the commands guide.
