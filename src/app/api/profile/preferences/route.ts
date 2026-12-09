import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getSettingsPreferences } from "@/lib/settings-preferences";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { preferences, writable } = await getSettingsPreferences(user.id);
    const response = NextResponse.json({ settings: preferences, writable });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return NextResponse.json({ error: "Unable to load saved preferences." }, { status: 500 });
  }
}
