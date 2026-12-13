import type { Network } from "@arcturus/service-testing";
import { HttpResponse } from "msw";
import { describe, expect } from "vite-plus/test";
import { z } from "zod";

import { mockGetManifest } from "../../clients/game-service/game-service.handlers.ts";
import { gameManifestFactory } from "../../test/factories/game-manifest.factory.ts";
import { test } from "../../test/test.ts";

// The test operator config lists alpha, beta and gamma, each at http://<id>.test.
const answerManifests = (
  network: Network,
  answers: Partial<Record<string, () => Response>>,
): void => {
  mockGetManifest(network, (url) => {
    const answer = answers[url.hostname.replace(/\.test$/u, "")];
    return answer === undefined ? HttpResponse.json(gameManifestFactory.build()) : answer();
  });
};

const manifestNamed = (name: string) => () =>
  HttpResponse.json(
    gameManifestFactory.build({ name: { en: name }, description: { en: `About ${name}.` } }),
  );

const cacheTimeToLiveMs = 30_000;

describe("GET /game-catalogue/list-games", () => {
  test("lists each game in the operator config with its name and description", async ({
    client,
    network,
  }) => {
    answerManifests(network, {
      alpha: manifestNamed("Alpha"),
      beta: manifestNamed("Beta"),
      gamma: manifestNamed("Gamma"),
    });

    const response = await client["game-catalogue"]["list-games"].$get();

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      games: [
        {
          id: "alpha",
          name: { en: "Alpha" },
          description: { en: "About Alpha." },
          available: true,
        },
        { id: "beta", name: { en: "Beta" }, description: { en: "About Beta." }, available: true },
        {
          id: "gamma",
          name: { en: "Gamma" },
          description: { en: "About Gamma." },
          available: true,
        },
      ],
    });
  });

  test("lists a game whose manifest can't be fetched as unavailable", async ({
    client,
    network,
  }) => {
    answerManifests(network, { beta: () => HttpResponse.error() });

    const response = await client["game-catalogue"]["list-games"].$get();

    expect(await response.json()).toMatchObject({
      games: [{ id: "alpha", available: true }, { id: "beta", available: false }, { id: "gamma" }],
    });
  });

  test("lists a game whose manifest is invalid as unavailable", async ({ client, network }) => {
    answerManifests(network, {
      beta: () => HttpResponse.json({ ...gameManifestFactory.build(), playerCounts: [] }),
    });

    const response = await client["game-catalogue"]["list-games"].$get();

    expect(await response.json()).toMatchObject({
      games: [{ id: "alpha" }, { id: "beta", available: false }, { id: "gamma" }],
    });
  });

  test("lists a game that declares an unsupported protocol major as unavailable", async ({
    client,
    network,
  }) => {
    answerManifests(network, {
      beta: () => HttpResponse.json({ ...gameManifestFactory.build(), protocolVersion: 2 }),
    });

    const response = await client["game-catalogue"]["list-games"].$get();

    expect(await response.json()).toMatchObject({
      games: [{ id: "alpha" }, { id: "beta", available: false }, { id: "gamma" }],
    });
  });

  test("lists a game that has never been fetched well with no name or description", async ({
    client,
    network,
  }) => {
    answerManifests(network, { beta: () => HttpResponse.error() });

    const response = await client["game-catalogue"]["list-games"].$get();

    expect(await response.json()).toMatchObject({
      games: [{ id: "alpha" }, { id: "beta", name: null, description: null }, { id: "gamma" }],
    });
  });

  test("keeps the last good manifest when a later fetch fails", async ({
    client,
    network,
    clock,
  }) => {
    answerManifests(network, { beta: manifestNamed("Beta") });
    await client["game-catalogue"]["list-games"].$get();
    answerManifests(network, { beta: () => HttpResponse.error() });
    clock.advance(cacheTimeToLiveMs);

    const response = await client["game-catalogue"]["list-games"].$get();

    expect(await response.json()).toMatchObject({
      games: [
        { id: "alpha" },
        { id: "beta", name: { en: "Beta" }, description: { en: "About Beta." }, available: false },
        { id: "gamma" },
      ],
    });
  });

  test("answers from the cache until its time-to-live passes", async ({
    client,
    network,
    clock,
  }) => {
    answerManifests(network, { beta: manifestNamed("Beta") });
    await client["game-catalogue"]["list-games"].$get();
    answerManifests(network, { beta: () => HttpResponse.error() });

    clock.advance(cacheTimeToLiveMs - 1);
    const cached = await client["game-catalogue"]["list-games"].$get();
    clock.advance(1);
    const refetched = await client["game-catalogue"]["list-games"].$get();

    expect(await cached.json()).toMatchObject({ games: [{}, { id: "beta", available: true }, {}] });
    expect(await refetched.json()).toMatchObject({
      games: [{}, { id: "beta", available: false }, {}],
    });
  });

  test("logs the error of a game that can't be reached, and the status of one that refuses", async ({
    client,
    network,
    captureLogs,
  }) => {
    answerManifests(network, {
      alpha: () => HttpResponse.error(),
      beta: () => new HttpResponse(null, { status: 503 }),
    });

    await client["game-catalogue"]["list-games"].$get();

    const unavailable = z
      .array(
        z.object({
          level: z.number(),
          gameId: z.string(),
          err: z.object({ message: z.string() }).optional(),
          status: z.number().optional(),
        }),
      )
      .parse(captureLogs().filter((record) => record.msg === "game unavailable"));
    expect(unavailable).toMatchObject([
      { level: 40, gameId: "alpha", err: {} },
      { level: 40, gameId: "beta", status: 503 },
    ]);
  });

  test("logs why a game's manifest can't be used", async ({ client, network, captureLogs }) => {
    answerManifests(network, {
      beta: () => HttpResponse.json({ ...gameManifestFactory.build(), playerCounts: [] }),
      gamma: () => HttpResponse.json({ ...gameManifestFactory.build(), protocolVersion: 2 }),
    });

    await client["game-catalogue"]["list-games"].$get();

    const unavailable = z
      .array(z.object({ level: z.number(), gameId: z.string(), reason: z.string() }))
      .parse(captureLogs().filter((record) => record.msg === "game unavailable"));
    expect(unavailable.map(({ level, gameId }) => ({ level, gameId }))).toStrictEqual([
      { level: 40, gameId: "beta" },
      { level: 40, gameId: "gamma" },
    ]);
    expect(unavailable[0]?.reason).toContain("playerCounts");
    expect(unavailable[1]?.reason).toContain("protocol major 2");
  });
});
