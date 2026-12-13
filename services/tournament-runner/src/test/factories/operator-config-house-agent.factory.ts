import { Factory } from "fishery";

import type { OperatorConfigHouseAgent } from "../../config.ts";

export const operatorConfigHouseAgentFactory = Factory.define<OperatorConfigHouseAgent>(
  ({ sequence }) => ({
    id: `agent-${sequence}`,
    name: `Test agent ${sequence}`,
    url: `http://agents.internal/agent-${sequence}`,
    game: "rock-paper-scissors",
    playerSecretVariable: "ROCK_SECRET",
  }),
);
