import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const recommendations = await prisma.projectRecommendation.findMany({
      where: { studentProfileId: user.studentProfileId },
      include: { project: { select: { id: true, title: true } } },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ history: recommendations });
  } catch (error) {
    console.error("Project recommendation history error:", error);
    return NextResponse.json({ error: "Unable to load portfolio evidence." }, { status: 500 });
  }
}
