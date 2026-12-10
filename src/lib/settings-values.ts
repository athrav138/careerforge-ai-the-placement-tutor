/**
 * Pure validation helpers for user settings preferences.
 * Kept free of server-only imports so it can be unit tested and reused by
 * both client-safe code and server routes.
 */

export const SETTINGS_PREFERENCES = {
  mentorTone: ["SUPPORTIVE", "DIRECT", "DETAILED"],
  recommendationFrequency: ["DAILY", "WEEKLY", "MONTHLY"],
  portfolioVisibility: ["PRIVATE", "PUBLIC"],
} as const;

export type SettingsPreferenceKey = keyof typeof SETTINGS_PREFERENCES;
export type SettingsPreferences = {
  mentorTone: string;
  recommendationFrequency: string;
  portfolioVisibility: string;
};

export const DEFAULT_SETTINGS_PREFERENCES: SettingsPreferences = {
  mentorTone: "SUPPORTIVE",
  recommendationFrequency: "WEEKLY",
  portfolioVisibility: "PRIVATE",
};

export const PREFERENCE_DESCRIPTIONS: Record<SettingsPreferenceKey, Record<string, string>> = {
  mentorTone: {
    SUPPORTIVE: "Encouraging explanations, constructive feedback, and guided learning.",
    DIRECT: "Concise, practical answers with clear actions and minimal unnecessary explanation.",
    DETAILED: "In-depth explanations, technical reasoning, examples, and step-by-step guidance.",
  },
  recommendationFrequency: {
    DAILY: "Check for new recommendations every day.",
    WEEKLY: "Check for new recommendations once a week.",
    MONTHLY: "Check for new recommendations once a month.",
  },
  portfolioVisibility: {
    PRIVATE: "Keep your portfolio preference private.",
    PUBLIC: "Anyone with your portfolio link can view your selected profile details and completed project evidence.",
  },
};

export function isPreferenceKey(key: string): key is SettingsPreferenceKey {
  return Object.prototype.hasOwnProperty.call(SETTINGS_PREFERENCES, key);
}

export function isValidPreferenceValue(key: SettingsPreferenceKey, value: unknown): value is string {
  return typeof value === "string" && (SETTINGS_PREFERENCES[key] as readonly string[]).includes(value);
}
