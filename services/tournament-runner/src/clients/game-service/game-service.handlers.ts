import { getManifestRouteConfig } from "@arcturus/game-protocol";
import type { GameManifest } from "@arcturus/game-protocol";
import type { Network } from "@arcturus/service-testing";
import { http, HttpResponse } from "msw";

import { gameManifestFactory } from "../../test/factories/game-manifest.factory.ts";

// Any host, so the handlers serve every game in the test operator config.
const getManifestPath = `*${getManifestRouteConfig.path}`;

const manifest = (): Response =>
  HttpResponse.json(gameManifestFactory.build() satisfies GameManifest);

export const getManifestHandler = http.get(getManifestPath, manifest);

export const gameServiceHandlers = [getManifestHandler];

/**
 * Answers every game's get-manifest endpoint with `response` (by default, as a
 * game does), and records the URL of each request. The endpoint has no request
 * body, so `response` gets the URL, to answer each game differently.
 */
export const mockGetManifest = (
  network: Network,
  response: (url: URL) => Response = manifest,
): { readonly requests: readonly URL[] } => {
  const requests: URL[] = [];
  network.use(
    http.get(getManifestPath, ({ request }) => {
      const url = new URL(request.url);
      requests.push(url);
      return response(url);
    }),
  );
  return { requests };
};
