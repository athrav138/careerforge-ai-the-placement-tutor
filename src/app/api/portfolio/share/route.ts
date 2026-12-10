import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getSettingsPreferences } from "@/lib/settings-preferences";

export const dynamic = "force-dynamic";

function privateResponse(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return privateResponse({ error: "Authentication required." }, 401);

    const { preferences, writable } = await getSettingsPreferences(user.id);
    const enabled = writable && preferences.portfolioVisibility === "PUBLIC" && Boolean(user.studentProfileId);
    return privateResponse({
      available: writable,
      enabled,
      path: enabled ? `/portfolio/${encodeURIComponent(user.studentProfileId!)}` : null,
    });
  } catch {
    return privateResponse({ error: "Unable to load public portfolio settings." }, 500);
  }
}
