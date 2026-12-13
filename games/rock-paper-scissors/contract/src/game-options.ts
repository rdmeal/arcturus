import { z } from "zod";

/** The keys of rock-paper-scissors' game options. */
export const gameOptionKey = z.enum(["rounds"]);

export type GameOptionKey = z.infer<typeof gameOptionKey>;
