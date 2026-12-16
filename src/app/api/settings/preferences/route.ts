import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import {
  DEFAULT_SETTINGS_PREFERENCES,
  PreferenceSchemaUnavailableError,
  getSettingsPreferences,
  isPreferenceKey,
  isValidPreferenceValue,
  updateSettingsPreference,
} from "@/lib/settings-preferences";

export const dynamic = "force-dynamic";

function noStore(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function GET() {
  const requestId = randomUUID();
  try {
    const user = await getCurrentUser();
    if (!user) return noStore(NextResponse.json({ error: "Authentication required." }, { status: 401 }));

    const { preferences, writable } = await getSettingsPreferences(user.id);
    return noStore(
      NextResponse.json({
        success: true,
        preferences,
        writable,
        // Honest capability flag: no scheduler consumes this preference yet.
        schedulingAvailable: false,
        ...(writable
          ? {}
          : {
              notice:
                "Saved preferences are temporarily unavailable because the account database needs a schema update. Defaults are shown and changes are disabled until it is applied.",
            }),
      }),
    );
  } catch (error) {
    console.error(JSON.stringify({ event: "settings_preferences_load_failed", requestId }));
    return noStore(
      NextResponse.json({ error: "Unable to load your saved preferences." }, { status: 500 }),
    );
  }
}

export async function PATCH(request: Request) {
  const requestId = randomUUID();
  try {
    const user = await getCurrentUser();
    if (!user) return noStore(NextResponse.json({ error: "Authentication required." }, { status: 401 }));

    const parsed = await readBoundedJsonBody(request, 16 * 1024);
    if ("error" in parsed) {
      return noStore(NextResponse.json({ error: parsed.error }, { status: parsed.status }));
    }
    const body: unknown = parsed.data;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return noStore(NextResponse.json({ error: "A valid settings object is required." }, { status: 400 }));
    }
    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);
    if (keys.length !== 1 || !keys.every(isPreferenceKey)) {
      return noStore(
        NextResponse.json({ error: "Update exactly one supported preference at a time." }, { status: 400 }),
      );
    }
    const key = keys[0];
    const value = input[key];
    if (!isPreferenceKey(key) || !isValidPreferenceValue(key, value)) {
      return noStore(NextResponse.json({ error: "That preference value is not supported." }, { status: 400 }));
    }

    const preferences = await updateSettingsPreference(user.id, key, value);
    return noStore(NextResponse.json({ success: true, preferences }));
  } catch (error) {
    if (error instanceof PreferenceSchemaUnavailableError) {
      return noStore(
        NextResponse.json(
          {
            error:
              "Preferences cannot be saved because the account database is missing the settings columns. The required migration has not been applied yet.",
            code: "DATABASE_SCHEMA_INCOMPATIBLE",
            preferences: { ...DEFAULT_SETTINGS_PREFERENCES },
          },
          { status: 503 },
        ),
      );
    }
    console.error(JSON.stringify({ event: "settings_preferences_save_failed", requestId }));
    return noStore(
      NextResponse.json({ error: "Unable to save this preference right now." }, { status: 500 }),
    );
  }
}
