import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

const defaultSettings = {
  mentorTone: "SUPPORTIVE",
  recommendationFrequency: "WEEKLY",
  portfolioVisibility: "PRIVATE",
};

function isMissingPreferenceColumn(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const value = error as {
    code?: unknown;
    meta?: { code?: unknown; driverAdapterError?: { cause?: { originalCode?: unknown } } };
  };
  const code = value.code ?? value.meta?.code ?? value.meta?.driverAdapterError?.cause?.originalCode;
  return code === "P2022" || code === "42703";
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    try {
      const profile = await prisma.studentProfile.findUnique({
        where: { userId: user.id },
        select: {
          mentorTone: true,
          recommendationFrequency: true,
          portfolioVisibility: true,
        },
      });

      const response = NextResponse.json({
        settings: profile ?? defaultSettings,
        writable: true,
      });
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (error) {
      if (!isMissingPreferenceColumn(error)) throw error;

      const response = NextResponse.json({
        settings: defaultSettings,
        writable: false,
      });
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  } catch {
    return NextResponse.json({ error: "Unable to load saved preferences." }, { status: 500 });
  }
}
