import { Factory } from "fishery";

import type { OperatorConfigFile } from "../../config.ts";
import { operatorConfigGameFactory } from "./operator-config-game.factory.ts";
import { operatorConfigHouseAgentFactory } from "./operator-config-house-agent.factory.ts";

export const operatorConfigFileFactory = Factory.define<OperatorConfigFile>(() => ({
  games: [operatorConfigGameFactory.build({ id: "rock-paper-scissors" })],
  houseAgents: [operatorConfigHouseAgentFactory.build()],
  resultPollIntervalSeconds: 5,
}));
