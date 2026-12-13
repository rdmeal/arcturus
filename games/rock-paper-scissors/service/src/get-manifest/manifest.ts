import type { GameManifest } from "@arcturus/game-protocol";
import { gameOptionKey } from "@arcturus/rock-paper-scissors-contract";

const playerCount = 2;

export const manifest: GameManifest = {
  protocolVersion: 1,
  version: "0.1.0",
  name: { en: "Rock-paper-scissors" },
  description: {
    en: "Two players pick rock, paper or scissors each round, and the most rounds won wins.",
  },
  playerCounts: [playerCount],
  results: { canTie: true, hasScores: true },
  options: [
    {
      key: gameOptionKey.enum.rounds,
      type: "integer",
      name: { en: "Rounds" },
      description: { en: "How many rounds the match plays." },
      minimum: 1,
      maximum: 99,
      default: 3,
    },
  ],
};
