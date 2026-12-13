import { Factory } from "fishery";

import type { OperatorConfigGame } from "../../config.ts";

export const operatorConfigGameFactory = Factory.define<OperatorConfigGame>(({ sequence }) => ({
  id: `game-${sequence}`,
  privateUrl: `http://game-${sequence}.internal`,
  publicBaseUrl: `https://game-${sequence}.example`,
}));
