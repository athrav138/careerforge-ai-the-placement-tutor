import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const conversations = await prisma.mentorConversation.findMany({
      where: { studentProfileId: user.studentProfileId },
      orderBy: { updatedAt: "desc" },
      include: { messages: { orderBy: { createdAt: "desc" }, take: 1, select: { content: true, createdAt: true } } },
    });
    return NextResponse.json({ conversations: conversations.map(({ messages, ...conversation }) => ({ ...conversation, lastMessage: messages[0] ?? null })) });
  } catch {
    return NextResponse.json({ error: "Unable to load mentor conversations." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const parsed = await readBoundedJsonBody(request, 16 * 1024, { allowEmpty: true });
    if (parsed.ok === false) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    const body = (parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data) ? parsed.data : {}) as Record<string, unknown>;
    if (body.title !== undefined && (typeof body.title !== "string" || body.title.trim().length > 120)) return NextResponse.json({ error: "Conversation title must be 120 characters or fewer." }, { status: 400 });
    const conversation = await prisma.mentorConversation.create({ data: { studentProfileId: user.studentProfileId, title: typeof body.title === "string" ? body.title.trim() || null : null } });
    return NextResponse.json({ conversation }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to start mentor conversation." }, { status: 500 });
  }
}
