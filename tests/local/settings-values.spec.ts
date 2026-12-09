import { expect, test } from "@playwright/test";
import {
  DEFAULT_SETTINGS_PREFERENCES,
  SETTINGS_PREFERENCES,
  isPreferenceKey,
  isValidPreferenceValue,
  type SettingsPreferenceKey,
} from "../../src/lib/settings-values";

test.describe("settings preference validation", () => {
  test("accepts every documented preference key and value", () => {
    for (const [key, values] of Object.entries(SETTINGS_PREFERENCES)) {
      expect(isPreferenceKey(key)).toBe(true);
      for (const value of values) {
        expect(isValidPreferenceValue(key as SettingsPreferenceKey, value)).toBe(true);
      }
    }
  });

  test("rejects unknown keys", () => {
    expect(isPreferenceKey("userId")).toBe(false);
    expect(isPreferenceKey("email")).toBe(false);
    expect(isPreferenceKey("__proto__")).toBe(false);
    expect(isPreferenceKey("")).toBe(false);
  });

  test("rejects invalid enum values", () => {
    expect(isValidPreferenceValue("mentorTone", "RUDE")).toBe(false);
    expect(isValidPreferenceValue("mentorTone", "supportive")).toBe(false);
    expect(isValidPreferenceValue("recommendationFrequency", "HOURLY")).toBe(false);
    expect(isValidPreferenceValue("portfolioVisibility", "PUBLIC ")).toBe(false);
    expect(isValidPreferenceValue("portfolioVisibility", 1)).toBe(false);
    expect(isValidPreferenceValue("portfolioVisibility", null)).toBe(false);
    expect(isValidPreferenceValue("portfolioVisibility", ["PUBLIC"])).toBe(false);
  });

  test("defaults match the documented safe values", () => {
    expect(DEFAULT_SETTINGS_PREFERENCES).toEqual({
      mentorTone: "SUPPORTIVE",
      recommendationFrequency: "WEEKLY",
      portfolioVisibility: "PRIVATE",
    });
  });
});
