import "server-only";

import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";
import {
  DEFAULT_SETTINGS_PREFERENCES,
  SETTINGS_PREFERENCES,
  isPreferenceKey,
  isValidPreferenceValue,
  type SettingsPreferenceKey,
  type SettingsPreferences,
} from "@/lib/settings-values";

export {
  DEFAULT_SETTINGS_PREFERENCES,
  PREFERENCE_DESCRIPTIONS,
  SETTINGS_PREFERENCES,
  isPreferenceKey,
  isValidPreferenceValue,
} from "@/lib/settings-values";
export type { SettingsPreferenceKey, SettingsPreferences } from "@/lib/settings-values";

const PREFERENCE_SELECT = {
  mentorTone: true,
  recommendationFrequency: true,
  portfolioVisibility: true,
} as const;

export class PreferenceSchemaUnavailableError extends Error {
  constructor() {
    super("Settings preference columns are not available in the database schema.");
    this.name = "PreferenceSchemaUnavailableError";
  }
}

/**
 * Reads the authenticated student's saved preferences.
 * Returns `writable: false` when the production database has not yet applied
 * the additive settings-preferences migration, instead of failing the page.
 */
export async function getSettingsPreferences(userId: string): Promise<{
  preferences: SettingsPreferences;
  writable: boolean;
}> {
  try {
    const profile = await prisma.studentProfile.findUnique({
      where: { userId },
      select: PREFERENCE_SELECT,
    });
    return {
      preferences: profile
        ? {
            mentorTone: profile.mentorTone,
            recommendationFrequency: profile.recommendationFrequency,
            portfolioVisibility: profile.portfolioVisibility,
          }
        : { ...DEFAULT_SETTINGS_PREFERENCES },
      writable: true,
    };
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return { preferences: { ...DEFAULT_SETTINGS_PREFERENCES }, writable: false };
    }
    throw error;
  }
}

/**
 * Persists exactly one preference for the authenticated student.
 * Only the supplied key is written, so concurrent updates to different
 * preferences cannot overwrite each other. Returns the persisted values.
 */
export async function updateSettingsPreference(
  userId: string,
  key: SettingsPreferenceKey,
  value: string,
): Promise<SettingsPreferences> {
  try {
    const saved = await prisma.studentProfile.upsert({
      where: { userId },
      create: { userId, [key]: value },
      update: { [key]: value },
      select: PREFERENCE_SELECT,
    });
    return {
      mentorTone: saved.mentorTone,
      recommendationFrequency: saved.recommendationFrequency,
      portfolioVisibility: saved.portfolioVisibility,
    };
  } catch (error) {
    if (isMissingSchemaError(error)) throw new PreferenceSchemaUnavailableError();
    throw error;
  }
}
