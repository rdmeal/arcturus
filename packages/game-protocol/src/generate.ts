import { writeFile } from "node:fs/promises";

import { documentFile } from "./document-file.ts";
import { gameProtocolDocument } from "./document.ts";

const indent = 2;

await writeFile(documentFile, `${JSON.stringify(gameProtocolDocument(), null, indent)}\n`);
