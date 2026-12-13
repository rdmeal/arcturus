import { gameManifest } from "@arcturus/game-protocol";
import type { GameManifest } from "@arcturus/game-protocol";
import { Factory } from "fishery";

// Parsed after overrides are applied, so a default answer can't drift from the protocol.
export const gameManifestFactory = Factory.define<GameManifest>(({ sequence, afterBuild }) => {
  afterBuild((manifest) => gameManifest.parse(manifest));
  return {
    protocolVersion: 1,
    version: "1.0.0",
    name: { en: `Test game ${sequence}` },
    description: { en: "A game for tests." },
    playerCounts: [2],
    results: { canTie: true, hasScores: true },
    options: [],
  };
});
