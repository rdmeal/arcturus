import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import {
  apiPageSettings,
  ConfigError,
  logSettings,
  parseSettings,
} from "@arcturus/service-runtime";
import { config as loadEnvFiles } from "dotenv";
import { parse as parseJsonc, printParseErrorCode } from "jsonc-parser";
import type { ParseError } from "jsonc-parser";
import { z } from "zod";

const highestPort = 65_535;

const schema = z.object({
  PORT: z.string().regex(/^\d+$/u).transform(Number).pipe(z.number().max(highestPort)),
  DATABASE_URL: z.url(),
  OPERATOR_CONFIG_PATH: z.string().min(1),
  ...logSettings,
  ...apiPageSettings,
});

type Settings = z.output<typeof schema>;

const gameId = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u, {
  message: "A game ID must be kebab-case, such as rock-paper-scissors.",
});

const game = z.strictObject({
  id: gameId,
  privateUrl: z.url(),
  publicBaseUrl: z.url(),
});

const houseAgent = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  url: z.url(),
  game: gameId,
  playerSecretVariable: z.string().min(1),
});

const matchSettings = z.strictObject({
  decisionDeadlineSeconds: z.int().positive().optional(),
  errorBudget: z.int().positive().optional(),
  maximumMatchDurationSeconds: z.int().positive().optional(),
});

const fileSchema = z.strictObject({
  games: z.array(game),
  houseAgents: z.array(houseAgent),
  defaultMatchSettings: matchSettings.optional(),
  resultPollIntervalSeconds: z.int().positive(),
});

export type OperatorConfigGame = z.input<typeof game>;
export type OperatorConfigHouseAgent = z.input<typeof houseAgent>;
export type OperatorConfigFile = z.input<typeof fileSchema>;

const duplicateIndexes = (ids: readonly string[]): number[] =>
  ids.flatMap((id, index) => (ids.indexOf(id) < index ? [index] : []));

// A refinement rather than a transform, so a missing secret is reported with the other issues, at its field.
const checkedFileSchema = (env: Record<string, string | undefined>) =>
  fileSchema.superRefine((file, context) => {
    const gameIds = file.games.map(({ id }) => id);
    for (const index of duplicateIndexes(gameIds)) {
      context.addIssue({
        code: "custom",
        path: ["games", index, "id"],
        message: "Game IDs must be unique.",
      });
    }
    for (const index of duplicateIndexes(file.houseAgents.map(({ id }) => id))) {
      context.addIssue({
        code: "custom",
        path: ["houseAgents", index, "id"],
        message: "House agent IDs must be unique.",
      });
    }
    for (const [index, agent] of file.houseAgents.entries()) {
      if (!gameIds.includes(agent.game)) {
        context.addIssue({
          code: "custom",
          path: ["houseAgents", index, "game"],
          message: `No game in the operator config has the ID ${agent.game}.`,
        });
      }
      if ((env[agent.playerSecretVariable] ?? "") === "") {
        context.addIssue({
          code: "custom",
          path: ["houseAgents", index, "playerSecretVariable"],
          message: `The environment variable ${agent.playerSecretVariable} must hold the agent's player secret.`,
        });
      }
    }
  });

type MatchSettings = z.output<typeof matchSettings>;

export interface Config {
  readonly port: number;
  readonly database: Readonly<{ connectionString: string }>;
  readonly log: Readonly<{ level: Settings["LOG_LEVEL"]; format: Settings["LOG_FORMAT"] }>;
  readonly apiPage: Readonly<{ enabled: boolean }>;
  readonly games: readonly Readonly<{ id: string; privateUrl: string; publicBaseUrl: string }>[];
  readonly houseAgents: readonly Readonly<{
    id: string;
    name: string;
    url: string;
    game: string;
    playerSecret: string;
  }>[];
  readonly defaultMatchSettings: Readonly<MatchSettings>;
  readonly resultPollIntervalSeconds: number;
}

const lineAndColumn = (text: string, offset: number): string => {
  const before = text.slice(0, offset).split("\n");
  return `line ${before.length}, column ${(before.at(-1) ?? "").length + 1}`;
};

const parseOperatorConfig = (
  path: string,
  text: string,
  env: Record<string, string | undefined>,
): z.output<typeof fileSchema> => {
  const errors: ParseError[] = [];
  const value: unknown = parseJsonc(text, errors, { allowTrailingComma: true });
  const [error] = errors;
  if (error !== undefined) {
    throw new ConfigError(
      `The operator config ${path} has a syntax error at ${lineAndColumn(text, error.offset)}: ${printParseErrorCode(error.error)}`,
    );
  }
  const result = checkedFileSchema(env).safeParse(value);
  if (!result.success) {
    throw new ConfigError(
      `The operator config ${path} is invalid:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
};

export const parseConfig = (
  env: Record<string, string | undefined>,
  operatorConfigText: string,
): Config => {
  const settings = parseSettings(schema, env);
  const file = parseOperatorConfig(settings.OPERATOR_CONFIG_PATH, operatorConfigText, env);
  return Object.freeze({
    port: settings.PORT,
    database: Object.freeze({ connectionString: settings.DATABASE_URL }),
    log: Object.freeze({ level: settings.LOG_LEVEL, format: settings.LOG_FORMAT }),
    apiPage: Object.freeze({ enabled: settings.API_PAGE_ENABLED }),
    games: Object.freeze(file.games.map((entry) => Object.freeze({ ...entry }))),
    houseAgents: Object.freeze(
      file.houseAgents.map(({ playerSecretVariable, ...agent }) =>
        Object.freeze({ ...agent, playerSecret: env[playerSecretVariable] ?? "" }),
      ),
    ),
    defaultMatchSettings: Object.freeze({ ...file.defaultMatchSettings }),
    resultPollIntervalSeconds: file.resultPollIntervalSeconds,
  });
};

const readOperatorConfig = (packageFolder: string, path: string | undefined): string => {
  // A missing path is left to parseConfig, which names the missing setting.
  if (path === undefined || path === "") {
    return "";
  }
  try {
    return readFileSync(resolve(packageFolder, path), "utf8");
  } catch (error) {
    throw new ConfigError(`Can't read the operator config ${path}: ${String(error)}`);
  }
};

export const loadConfig = (): Config => {
  const packageFolder = join(import.meta.dirname, "..");
  const fileValues: Record<string, string> = {};
  // dotenv keeps the first value it finds, so `.env` overrides `.env.development`.
  loadEnvFiles({
    path: [join(packageFolder, ".env"), join(packageFolder, ".env.development")],
    processEnv: fileValues,
    quiet: true,
  });
  const env = { ...fileValues, ...process.env };
  return parseConfig(env, readOperatorConfig(packageFolder, env.OPERATOR_CONFIG_PATH));
};
