---
type: adr
status: accepted
date: 2026-12-12
summary: Test fakes of protocol endpoints, and the factories behind their responses, use the protocol package's schemas and route values so they can't drift in shape, and behaviour across calls is covered by end-to-end tests of the main cases, with no Pact, whose consumer-driven model is inverted for a protocol the platform publishes and is the only consumer of.
tags: [testing, game-protocol, player-protocol]
---

# Test protocol contracts with shared schemas and end-to-end tests

## Context

Services are tested through their own API, with their neighbours faked at the network level with MSW ([Test services through their API](./0032-test-services-through-their-api.md), [Fake outbound HTTP in tests with MSW](./0033-fake-outbound-http-in-tests-with-msw.md)). The tournament runner and the player gateway fake game services, and core games fake the gateway. Each fake encodes an assumption about the other side, and a fake that drifts from the real service lets both pass their tests while they disagree.

Both sides implement the same route values from the protocol package ([Write the protocols in zod and publish the generated OpenAPI document](./0064-write-the-protocols-in-zod-and-publish-generated-openapi.md)). That fixes request and response shapes, and status codes. It doesn't fix behaviour across calls: what an unknown match answers, that a late decision outcome is ignored, that starting a match twice starts it once.

Contract-testing tools come in two kinds. Consumer-driven tools such as Pact record what each consumer expects, including behaviour across calls, and replay it against the real provider, with a broker to share contracts between repositories. Schema-driven tools such as Schemathesis or Specmatic check a running provider against its OpenAPI document, one call at a time.

## Decision

We will test protocol contracts in this repository with shared schemas and end-to-end tests.

- Fakes of protocol endpoints parse requests with, and type their responses from, the protocol package's schemas and route values, never copies.
- Factories that build protocol responses parse their output with the protocol's response schemas.
- Behaviour across calls is covered by end-to-end tests of the main cases, running the real services together.
- We will not use a contract-testing tool.

## Consequences

- The platform's fakes of games, and core games' fakes of the gateway, can't drift from the protocol in shape or status codes.
- Behaviour across calls is tested only in end-to-end tests, which are slower and cover the main cases rather than every rule. A fake can still answer a case differently from the real service in a way that only an end-to-end test would catch.
- No second style of test, broker or native dependency is added.
- Games from other repositories aren't checked by any of this. A conformance check that authors can run is an idea for later.

## Alternatives considered

- **Pact:** catches behaviour mismatches across calls, but its model is consumer-driven, while here the platform publishes the protocol and is the only consumer of game endpoints, so the consumer contracts would restate the protocol. It also adds a second style of test, provider-state hooks in every game, a broker for other repositories and a native dependency, for a payoff, independent deploys across teams, that doesn't apply to one repository released together.
- **A schema-driven tool such as Schemathesis:** cheap, and works against games in any language, but checks single calls only. It may be a first step for the conformance check.
