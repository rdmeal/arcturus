---
type: pattern
summary: Use when code under test calls another service over HTTP — give each endpoint a default MSW handler next to its client, and override it in the test with a mock<Endpoint>() helper that returns a request recorder when the call is the behaviour.
tags: [backend, testing]
---

# Service endpoint mocks

Tests fake other services at the network level with MSW, so the service's real clients run in every test. Each endpoint has one default handler and one override helper, so every test fakes a given endpoint the same way.

## When to use it

- Any test whose code calls another service over HTTP through a client in its dependencies: a game service, the player gateway, the tournament runner, a player's endpoint.
- Asserting what was sent to another service, when the outbound call is the behaviour under test.

## When not to

- Never replace a client in the dependencies with a fake object. Fake the endpoint instead, so the client's URL building, parsing and error mapping are tested.
- Never fake the service under test. Its own API is called through the `client` fixture (see [Service API tests](./service-api-test.md)).

## Rules

1. The MSW server comes from the `network` fixture in `packages/service-testing`. It runs with `onUnhandledFrame: 'error'` (MSW 3's name for strict mode), so a call with no handler is rejected, and its handlers are reset after every test. The fixture also fails the test as it ends if any call had no handler, or any handler threw, because the code under test may catch the failure or take it for a neighbour's. The fixture is installed for every test, so a test that never asks for `network` meets the strict server too. Never change that option.
2. Each client lives in `src/clients/<service>/<service>.ts`, and its handlers next to it, in `src/clients/<service>/<service>.handlers.ts`. The handlers file is test-only code: production code never imports it.
3. For every endpoint the client calls, the module exports a default handler, `<endpoint>Handler`, that answers with a valid success response built by a [factory](./service-test-data.md). An endpoint that answers with no body, such as a 204, needs no factory. The module also exports the list of all its defaults, `<service>Handlers`, and the service's `src/test/test.ts` passes every client's defaults to `createServiceTest` as `handlers`.
4. For every endpoint, the module also exports an override helper named `mock<Endpoint>`, such as `mockStartMatch`. It takes the `network` fixture and an optional function from the parsed request body to a response, installs a handler with `network.use(...)`, and returns a recorder. Without the function, it answers as the default does. It takes a function rather than a response because MSW reads a response's body only once, so an answer given to more than one request has to be built for each. For an endpoint with no request body, such as a `GET`, the function takes the request's URL instead, so a test can answer each host differently, such as one game failing while the others answer.
5. The recorder's `requests` holds each request body that endpoint received, in order, parsed with the endpoint's zod request schema (for a protocol endpoint, the protocol package's, as rule 10 says). A body that fails to parse makes the handler throw, which fails the test (rule 1). For an endpoint with no request body, `requests` holds each request's URL.
6. Default handlers don't record. A test that cares what was sent, or needs a different answer, overrides the endpoint in its body with the `mock<Endpoint>` helper. Never add a recorder to a default.
7. Assert on what was sent only when the call is the behaviour under test, such as "starting a match sends the tournament's game options". Otherwise, assert on what the service does with the answer.
8. To test a failing neighbour, override the endpoint with the failure: an error status with problem details, built with `problemResponse` from `packages/service-testing`, a malformed body, or a network error with `HttpResponse.error()`. Don't write a separate default for failures, and never throw in a handler to fake one.
9. Never call `network.resetHandlers()` or `network.close()` in a test. The fixture handles both.
10. When the endpoint belongs to a published protocol, such as a game service's endpoints faked by the tournament runner or the player gateway's faked by a game, the handlers module takes the request schema and the response types from the protocol package's schemas and route values. Never copy them into the client, the handlers or the test.
11. A factory that builds a response for a protocol endpoint parses what it builds with the protocol's response schema, so a default answer can't drift from the contract. Behaviour across several calls, such as what an unknown match answers, is left to end-to-end tests.

## Exemplar

- `services/example/src/clients/inbox/inbox.handlers.ts`, `receiveMessageHandler`, `inboxHandlers` and `mockReceiveMessage`: a default answering 204 for any host, the list of defaults, and an override that records each parsed request body.
- `services/example/src/messaging/deliver-message/deliver-message.test.ts`: the recorder asserted where the call is the behaviour, and overrides answering with `problemResponse` to test a rejecting and a failing neighbour.
- Protocol endpoints (rules 10 and 11): `services/tournament-runner/src/clients/game-service/game-service.handlers.ts`, `getManifestHandler` and `mockGetManifest`, faking a game service's get-manifest endpoint with the path from the game protocol package's `getManifestRouteConfig` and a response typed `GameManifest`; and `services/tournament-runner/src/test/factories/game-manifest.factory.ts`, which parses every manifest it builds with the protocol's `gameManifest` schema. `mockGetManifest` also shows rule 4's form for an endpoint with no request body.

## Related

- [Fake outbound HTTP in tests with MSW](../adr/0033-fake-outbound-http-in-tests-with-msw.md)
- [Test protocol contracts with shared schemas and end-to-end tests](../adr/0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md)
- [Code principles](../develop/code-principles.md): rules 30 (test behaviour, not implementation) and 32 (a test shows only the values it depends on).
- [Service API tests](./service-api-test.md)
- [Service test data factories](./service-test-data.md): builds the responses.
- [Service composition root](./service-composition-root.md): every outbound call goes through a client in the dependencies.
