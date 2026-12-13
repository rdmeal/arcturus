import { localizedText } from "@arcturus/game-protocol";
import { z } from "zod";

export const listGamesOutput = z.object({
  games: z.array(
    z.object({
      id: z.string(),
      // From the last good manifest, or null if the game has never answered with one.
      name: localizedText.nullable(),
      description: localizedText.nullable(),
      available: z.boolean(),
    }),
  ),
});

export type ListGamesOutput = z.infer<typeof listGamesOutput>;
