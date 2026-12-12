---
type: adr
status: accepted
date: 2026-12-12
summary: The player gateway checks every resolved address in an undici Agent's connect.lookup against net.BlockList, follows no redirects and caps response size, exempting house agent entries and an operator allowlist, because a check before the request leaves a DNS rebinding gap and the SSRF libraries available in December 2026 don't fit undici or are too young.
tags: [architecture, player-protocol, security]
---

# Guard deliveries to players against SSRF when the connection is made

## Context

Users register players by URL at runtime ([Co-host game services and register players at runtime](./0005-co-host-game-services-and-register-players-at-runtime.md)), and the player gateway is the only part of Arcturus that contacts them ([Deliver decision requests through a player gateway](./0003-deliver-decision-requests-through-a-player-gateway.md)). The gateway sits on the private network beside the tournament runner, the game services, Postgres and the telemetry collector.

Without protection, a user could register `http://tournament-runner:…` or a cloud metadata address as a player. The gateway would `POST` to it, and the response body would land in the decision log, which the user can read. That is server-side request forgery: reading internal `POST` endpoints, and probing which internal ports are open from timing and errors. On a single-user, self-hosted installation the only user is the operator, so the risk is small. On a public, multi-user installation it is real.

The well-known pitfall is checking the address first and then letting the HTTP client resolve the name again. DNS can answer differently the second time (DNS rebinding). Two 2026 advisories show exactly this with undici: Budibase's REST datasource (GHSA-v42f-v8xc-j435) and link-preview-js (CVE-2026-61704). Both were fixed by checking inside undici's connect step.

Some legitimate players are on private addresses. House agents run beside the platform, and a self-hoster may register players on their own network.

The gateway runs on Node 26, whose `fetch` is undici. As of December 2026:

- `request-filtering-agent` is established, but it is an `http.Agent` for `node:http`, node-fetch and axios, not undici;
- `ssrf-guard` pins addresses through an undici agent, but it is young and its maintenance and adoption couldn't be checked, which [Guard the dependency supply chain](./0020-guard-the-dependency-supply-chain.md) weighs against;
- undici documents `connect.lookup` as its DNS hook, and Node has a built-in `net.BlockList`.

## Decision

We will check every address the gateway connects to for a player inside undici's connect step.

- **An undici `Agent` with a custom `connect.lookup`** resolves the host and rejects any address in a `net.BlockList`. The address checked is the address connected to.
- **A URL whose host is an IP literal is checked before the request**, because it never goes through the lookup.
- **The blocked ranges** are loopback, private, link-local, CGNAT, multicast, unspecified and cloud metadata addresses, for IPv4 and IPv6, including IPv4-mapped IPv6 forms.
- **Redirects are never followed**, and **response bodies are capped** at 64 KiB.
- **House agent registry entries are exempt.** The exemption belongs to the entry, not its URL, so a user who registers a house agent's private URL as their own player doesn't inherit it.
- **The operator config may allow extra private hosts or CIDRs**, for players on a self-hoster's network.
- **HTTP and HTTPS are both allowed**, since self-hosted players often have no TLS.
- **A refused address is an invalid response**, reported to the game ([Classify each player response as an action, a retry or an invalid response](./0076-classify-player-responses-as-action-retry-or-invalid.md)), because the registered URL is the player's own fault. URLs aren't checked at registration.

## Consequences

- DNS rebinding can't get past the check, because resolution and the check are one step.
- The guard is about 50 lines of our own code, with no dependency beyond `undici`. It is security-critical code that we maintain, so it gets its own tests: a real local server (refused, and allowed through an allowlist entry), IP literals, IPv4-mapped IPv6, and a stubbed resolver that returns a private address for a public-looking name.
- MSW intercepts requests before undici connects ([Fake outbound HTTP in tests with MSW](./0033-fake-outbound-http-in-tests-with-msw.md)), so the gateway's API tests never reach the guard. An end-to-end test checks that the real gateway delivers through it: a player at a private address that isn't allowlisted is refused.
- Every outbound call to a player has to go through the guarded agent. A new code path that calls plain `fetch` would bypass it, which the end-to-end test is there to catch.
- A player owner whose URL is refused learns why only from the decision log, since registration doesn't check.
- The guard doesn't stop the gateway from flooding a public third-party URL. That needs delivery limits per player and per host, which are left for later.
- An egress proxy remains the stronger defence for a public installation, if one is ever run.

## Alternatives considered

- **Checking the address before the request:** leaves the DNS rebinding gap the advisories above describe.
- **`request-filtering-agent`:** established, but built for `node:http` agents, so the gateway would need a client other than undici's `fetch`.
- **`ssrf-guard`:** fits undici, but too young and unproven for security-critical code.
- **An egress proxy such as Smokescreen:** enforces the policy at the network, outside the code, but adds a container to run and configure before any public installation needs it.
- **Checking URLs at registration as well:** friendlier, but the runner would need the blocklist and allowlist too, and delivery would still have to check.
