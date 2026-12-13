import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { apiPageSettings, ConfigError, logSettings, parseSettings } from "./settings.ts";

const schema = z.object({ ...logSettings });

const parseLoudLevel = () => parseSettings(schema, { LOG_LEVEL: "loud" });
const parseXmlFormat = () => parseSettings(schema, { LOG_FORMAT: "xml" });

const apiPageSchema = z.object({ ...apiPageSettings });
const parseMaybeApiPage = () => parseSettings(apiPageSchema, { API_PAGE_ENABLED: "maybe" });

describe("parseSettings", () => {
  test("defaults LOG_LEVEL to info and LOG_FORMAT to json when unset", () => {
    expect(parseSettings(schema, {})).toStrictEqual({ LOG_LEVEL: "info", LOG_FORMAT: "json" });
  });

  test("rejects an invalid LOG_LEVEL with a readable message naming the setting", () => {
    expect(parseLoudLevel).toThrow(ConfigError);
    expect(parseLoudLevel).toThrow(/LOG_LEVEL/u);
  });

  test("rejects an invalid LOG_FORMAT with a readable message naming the setting", () => {
    expect(parseXmlFormat).toThrow(ConfigError);
    expect(parseXmlFormat).toThrow(/LOG_FORMAT/u);
  });
});

describe("apiPageSettings", () => {
  test("the API page is off when API_PAGE_ENABLED is missing", () => {
    expect(parseSettings(apiPageSchema, {})).toStrictEqual({ API_PAGE_ENABLED: false });
  });

  test("setting API_PAGE_ENABLED to true turns the API page on", () => {
    expect(parseSettings(apiPageSchema, { API_PAGE_ENABLED: "true" })).toStrictEqual({
      API_PAGE_ENABLED: true,
    });
  });

  test("an API_PAGE_ENABLED that isn't a boolean is a ConfigError naming it", () => {
    expect(parseMaybeApiPage).toThrow(ConfigError);
    expect(parseMaybeApiPage).toThrow(/API_PAGE_ENABLED/u);
  });
});
