import { fileURLToPath } from "node:url";

/** The committed OpenAPI document, at the package root. */
export const documentFile = fileURLToPath(new URL("../openapi.json", import.meta.url));
