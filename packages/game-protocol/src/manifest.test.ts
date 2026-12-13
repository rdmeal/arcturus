import { describe, expect, test } from "vite-plus/test";

import { gameManifest, gameOptionDefinition, protocolMajor } from "./manifest.ts";

const text = { en: "Text" };

const enumOption = {
  key: "deck",
  name: text,
  description: text,
  type: "enum",
  values: [
    { value: "short", name: text },
    { value: "full", name: text },
  ],
  default: "full",
};

const multiEnumOption = { ...enumOption, key: "suits", type: "multiEnum", default: ["short"] };

const integerOption = {
  key: "rounds",
  name: text,
  description: text,
  type: "integer",
  minimum: 1,
  maximum: 99,
  default: 3,
};

const booleanOption = {
  key: "jokers",
  name: text,
  description: text,
  type: "boolean",
  default: false,
};

const manifest = {
  protocolVersion: 1,
  version: "1.0.0",
  name: text,
  description: text,
  playerCounts: [2],
  results: { canTie: true, hasScores: false },
  options: [integerOption],
};

describe("gameOptionDefinition", () => {
  test("an enum option parses", () => {
    expect(gameOptionDefinition.safeParse(enumOption).success).toBe(true);
  });

  test("a multiEnum option parses", () => {
    expect(gameOptionDefinition.safeParse(multiEnumOption).success).toBe(true);
  });

  test("an integer option parses", () => {
    expect(gameOptionDefinition.safeParse(integerOption).success).toBe(true);
  });

  test("a boolean option parses", () => {
    expect(gameOptionDefinition.safeParse(booleanOption).success).toBe(true);
  });

  test.for([enumOption, multiEnumOption, integerOption, booleanOption])(
    "an option without a default is rejected ($type)",
    ({ default: _default, ...option }) => {
      expect(gameOptionDefinition.safeParse(option).success).toBe(false);
    },
  );

  test("an enum default that isn't one of its values is rejected", () => {
    const option = { ...enumOption, default: "huge" };

    expect(gameOptionDefinition.safeParse(option).success).toBe(false);
  });

  test("a multiEnum default with a value it doesn't define is rejected", () => {
    const option = { ...multiEnumOption, default: ["short", "huge"] };

    expect(gameOptionDefinition.safeParse(option).success).toBe(false);
  });

  test.for([0, 100])("an integer default outside its bounds is rejected (%i)", (outside) => {
    const option = { ...integerOption, default: outside };

    expect(gameOptionDefinition.safeParse(option).success).toBe(false);
  });

  test("an integer option whose minimum exceeds its maximum is rejected", () => {
    const option = { ...integerOption, minimum: 5, maximum: 4, default: 5 };

    // No default fits such bounds, so the issue on `maximum` is what shows this rule.
    const paths = gameOptionDefinition.safeParse(option).error?.issues.map((issue) => issue.path);
    expect(paths).toContainEqual(["maximum"]);
  });

  test("an enum with a repeated value is rejected", () => {
    const option = { ...enumOption, values: [...enumOption.values, { value: "full", name: text }] };

    expect(gameOptionDefinition.safeParse(option).success).toBe(false);
  });

  test("a multiEnum default with a repeated value is rejected", () => {
    const option = { ...multiEnumOption, default: ["short", "short"] };

    expect(gameOptionDefinition.safeParse(option).success).toBe(false);
  });

  test.for(["__proto__", "has space", "Rounds", " "])(
    "an option key that isn't camelCase is rejected (%s)",
    (key) => {
      const option = { ...booleanOption, key };

      expect(gameOptionDefinition.safeParse(option).success).toBe(false);
    },
  );

  test.for(["constructor", "toString"])(
    "an option key every JavaScript object inherits is rejected (%s)",
    (key) => {
      const option = { ...booleanOption, key };

      expect(gameOptionDefinition.safeParse(option).success).toBe(false);
    },
  );
});

describe("gameManifest", () => {
  test("a manifest with two options sharing a key is rejected", () => {
    const sharedKey = {
      ...manifest,
      options: [integerOption, { ...booleanOption, key: "rounds" }],
    };

    expect(gameManifest.safeParse(sharedKey).success).toBe(false);
  });

  test("a manifest with a repeated player count is rejected", () => {
    const repeated = { ...manifest, playerCounts: [2, 2] };

    expect(gameManifest.safeParse(repeated).success).toBe(false);
  });

  test("a manifest for another protocol major is rejected, but its major can still be read", () => {
    const nextMajor = { ...manifest, protocolVersion: 2 };

    expect(gameManifest.safeParse(nextMajor).success).toBe(false);
    expect(protocolMajor.parse(nextMajor).protocolVersion).toBe(2);
  });
});
