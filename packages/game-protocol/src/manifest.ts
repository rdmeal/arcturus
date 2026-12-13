import { z } from "zod";

/** Text by language tag, in which English is required: docs/adr/0082-shape-the-game-manifest-for-protocol-major-1.md. */
export const localizedText = z
  .object({ en: z.string().min(1) })
  .catchall(z.string().min(1))
  .meta({ id: "LocalizedText", description: "Text by language tag. `en` is required." });

export type LocalizedText = z.infer<typeof localizedText>;

const isDistinct = (items: readonly unknown[]): boolean => new Set(items).size === items.length;

const optionKeyPattern = "^[a-z][a-zA-Z0-9]*$";

// The converter keeps a regex's flags in the published pattern, which then matches nothing,
// so the document gets the pattern as a plain string (protocol-package rule 4).
const optionKey = z
  .string()
  .regex(new RegExp(optionKeyPattern, "u"))
  .meta({ pattern: optionKeyPattern })
  // A key every object inherits, such as `constructor`, would read as set when a game fills in defaults.
  .refine((key) => !(key in Object.prototype), {
    message: "The key must not be a name every JavaScript object inherits, such as constructor.",
  });

const optionFields = {
  key: optionKey,
  name: localizedText,
  description: localizedText,
};

const enumValue = z.object({ value: z.string().min(1), name: localizedText });

const enumValues = z
  .array(enumValue)
  .min(1)
  .refine((values) => isDistinct(values.map((defined) => defined.value)), {
    message: "Values must be distinct.",
  });

const definesValue = (values: readonly z.infer<typeof enumValue>[], value: string): boolean =>
  values.some((defined) => defined.value === value);

const enumOption = z
  .object({ ...optionFields, type: z.literal("enum"), values: enumValues, default: z.string() })
  .refine((option) => definesValue(option.values, option.default), {
    path: ["default"],
    message: "The default must be one of the option's values.",
  })
  .meta({ id: "EnumOptionDefinition" });

const multiEnumOption = z
  .object({
    ...optionFields,
    type: z.literal("multiEnum"),
    values: enumValues,
    // The refinement below checks it; this publishes it in the OpenAPI document.
    default: z.array(z.string()).meta({ uniqueItems: true }),
  })
  .refine((option) => option.default.every((value) => definesValue(option.values, value)), {
    path: ["default"],
    message: "Every default value must be one of the option's values.",
  })
  .refine((option) => isDistinct(option.default), {
    path: ["default"],
    message: "Default values must be distinct.",
  })
  .meta({ id: "MultiEnumOptionDefinition" });

const integerOption = z
  .object({
    ...optionFields,
    type: z.literal("integer"),
    minimum: z.int(),
    maximum: z.int(),
    default: z.int(),
  })
  .refine((option) => option.minimum <= option.maximum, {
    path: ["maximum"],
    message: "The maximum must not be less than the minimum.",
  })
  .refine((option) => option.default >= option.minimum && option.default <= option.maximum, {
    path: ["default"],
    message: "The default must lie between the minimum and the maximum.",
  })
  .meta({ id: "IntegerOptionDefinition" });

const booleanOption = z
  .object({
    ...optionFields,
    type: z.literal("boolean"),
    default: z.boolean(),
  })
  .meta({ id: "BooleanOptionDefinition" });

/** One game option: docs/adr/0083-define-game-options-as-ordered-typed-definitions.md. */
export const gameOptionDefinition = z
  .discriminatedUnion("type", [enumOption, multiEnumOption, integerOption, booleanOption])
  .meta({ id: "GameOptionDefinition" });

export type GameOptionDefinition = z.infer<typeof gameOptionDefinition>;

export const suggestedMatchSettings = z
  .object({
    decisionDeadlineSeconds: z.int().positive().optional(),
    errorBudget: z.int().positive().optional(),
    maximumMatchDurationSeconds: z.int().positive().optional(),
  })
  .meta({ id: "SuggestedMatchSettings" });

export type SuggestedMatchSettings = z.infer<typeof suggestedMatchSettings>;

const hasUniqueKeys = (options: readonly GameOptionDefinition[]): boolean =>
  isDistinct(options.map((option) => option.key));

/** A game service's description of itself: docs/adr/0082-shape-the-game-manifest-for-protocol-major-1.md. */
export const gameManifest = z
  .object({
    protocolVersion: z.literal(1),
    version: z.string().min(1),
    name: localizedText,
    description: localizedText,
    playerCounts: z
      .array(z.int().positive())
      .min(1)
      .refine(isDistinct, { message: "Player counts must be distinct." })
      // The refinement checks it; this publishes it in the OpenAPI document.
      .meta({ uniqueItems: true }),
    results: z.object({ canTie: z.boolean(), hasScores: z.boolean() }),
    options: z.array(gameOptionDefinition).refine(hasUniqueKeys, {
      message: "Option keys must be unique.",
    }),
    suggestedMatchSettings: suggestedMatchSettings.optional(),
  })
  .meta({ id: "GameManifest" });

export type GameManifest = z.infer<typeof gameManifest>;

/** Reads only a manifest's major, so a manifest for another major can be told apart from an invalid one. */
export const protocolMajor = z.looseObject({ protocolVersion: z.int().positive() });
