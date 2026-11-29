import { NextResponse } from "next/server";
import { getCurrentUser, toClientUser, type SafeUser } from "@/lib/auth-server";

export async function GET() {
  let user: SafeUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return NextResponse.json(
      { error: "Session verification is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!user) {
    return NextResponse.json({ user: null }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({ user: toClientUser(user) }, { headers: { "Cache-Control": "no-store" } });
}
