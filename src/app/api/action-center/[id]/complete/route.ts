import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

export async function POST(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const action = await prisma.$transaction(async (tx) => {
      const result = await tx.careerAction.updateMany({
        where: { id: params.id, studentProfileId: user.studentProfileId },
        data: { completed: true, completedAt: new Date() },
      });
      if (!result.count) return null;
      return tx.careerAction.findFirst({ where: { id: params.id, studentProfileId: user.studentProfileId } });
    });
    if (!action) return NextResponse.json({ error: "Action not found." }, { status: 404 });
    return NextResponse.json({ action });
  } catch (error) {
    console.error("Unable to complete career action:", error);
    return NextResponse.json({ error: "Unable to complete action." }, { status: 500 });
  }
}
