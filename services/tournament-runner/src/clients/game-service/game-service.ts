import { gameManifest, getManifestRouteConfig, protocolMajor } from "@arcturus/game-protocol";
import type { GameManifest } from "@arcturus/game-protocol";
import { z } from "zod";

/** The game protocol major the runner implements: docs/adr/0065-version-the-game-protocol-by-major-version.md. */
export const supportedProtocolMajor = 1;

/** What fetching a game's manifest found. Every reason it wasn't usable is an outcome, not an error. */
export type ManifestFetch =
  | { readonly kind: "fetched"; readonly manifest: GameManifest }
  | { readonly kind: "unsupported-major"; readonly major: number }
  | { readonly kind: "invalid"; readonly reason: string }
  | { readonly kind: "unreachable"; readonly error: unknown }
  | { readonly kind: "rejected"; readonly status: number };

export interface GameServiceClient {
  /** Fetches the manifest of the game service at `gameUrl`, its private URL. */
  readonly getManifest: (gameUrl: string) => Promise<ManifestFetch>;
}

// Short, because a user listing games waits for the slowest game.
const timeoutMs = 5000;

const endpointUrl = (gameUrl: string, path: string): string =>
  `${gameUrl.replace(/\/+$/u, "")}${path}`;

const readManifest = (body: unknown): ManifestFetch => {
  const major = protocolMajor.safeParse(body);
  if (!major.success) {
    return { kind: "invalid", reason: z.prettifyError(major.error) };
  }
  if (major.data.protocolVersion !== supportedProtocolMajor) {
    return { kind: "unsupported-major", major: major.data.protocolVersion };
  }
  const manifest = gameManifest.safeParse(body);
  return manifest.success
    ? { kind: "fetched", manifest: manifest.data }
    : { kind: "invalid", reason: z.prettifyError(manifest.error) };
};

const getManifest = async (gameUrl: string): Promise<ManifestFetch> => {
  let response: Response;
  try {
    response = await fetch(endpointUrl(gameUrl, getManifestRouteConfig.path), {
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    return { kind: "unreachable", error };
  }
  if (!response.ok) {
    await response.body?.cancel();
    return { kind: "rejected", status: response.status };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { kind: "invalid", reason: "The manifest is not JSON." };
  }
  return readManifest(body);
};

export const createGameServiceClient = (): GameServiceClient => Object.freeze({ getManifest });
