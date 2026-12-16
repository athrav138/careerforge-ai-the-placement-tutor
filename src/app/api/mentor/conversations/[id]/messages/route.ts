import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { GeminiConfigurationError } from "@/lib/gemini";
import { buildMentorContext } from "@/lib/mentor/context";
import { GeminiMentorError, getMentorResponse } from "@/lib/mentor/gemini";
import { selectMentorHistory } from "@/lib/mentor/history";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const MENTOR_MESSAGE_INTERVAL_MS = 5_000;
const recentMentorRequests = new Map<string, number>();

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser();
  } catch {
    return NextResponse.json({ error: "Authentication service unavailable." }, { status: 503 });
  }
  const params = await context.params;
  if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const now = Date.now();
  const rateKey = `${user.id}:mentor`;
  const lastRequest = recentMentorRequests.get(rateKey) ?? 0;
  if (now - lastRequest < MENTOR_MESSAGE_INTERVAL_MS) {
    return NextResponse.json({ error: "Please wait a moment before sending another message." }, { status: 429 });
  }
  recentMentorRequests.set(rateKey, now);

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!content || content.length > 2_000) return NextResponse.json({ error: "Message must be between 1 and 2,000 characters." }, { status: 400 });

  let conversation;
  let userMessage;
  try {
    conversation = await prisma.mentorConversation.findUnique({ where: { id: params.id }, include: { messages: { orderBy: { createdAt: "desc" }, take: 40 } } });
    if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    if (conversation.studentProfileId !== user.studentProfileId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    userMessage = await prisma.$transaction(async (tx) => {
      const message = await tx.mentorMessage.create({ data: { conversationId: conversation!.id, role: "USER", content } });
      await tx.mentorConversation.update({ where: { id: conversation!.id }, data: { updatedAt: new Date(), title: conversation!.title ?? content.slice(0, 72) } });
      return message;
    });
  } catch {
    return NextResponse.json({ error: "Unable to save your mentor message." }, { status: 500 });
  }
  try {
    const mentorContext = await buildMentorContext(user.studentProfileId);
    const { topic, items: history } = selectMentorHistory(
      [...conversation.messages].reverse().map((message) => ({ role: message.role === "ASSISTANT" ? "ASSISTANT" as const : "USER" as const, content: message.content })),
      conversation.title,
    );
    const mentorResponse = await getMentorResponse(mentorContext, history, content, topic);
    const assistantMessage = await prisma.$transaction(async (tx) => {
      const message = await tx.mentorMessage.create({ data: { conversationId: conversation.id, role: "ASSISTANT", content: mentorResponse.message, actions: mentorResponse.actions } });
      await tx.mentorConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
      return message;
    });
    return NextResponse.json({ userMessage, assistantMessage, actions: mentorResponse.actions });
  } catch (error) {
    console.error("Unable to generate mentor response:", error);
    if (error instanceof GeminiConfigurationError) return NextResponse.json({ error: "AI mentor is not configured." }, { status: 503 });
    if (error instanceof GeminiMentorError) return NextResponse.json({ error: "The AI mentor could not respond right now. Your message was saved." }, { status: 502 });
    return NextResponse.json({ error: "Unable to prepare personalized mentor context. Your message was saved." }, { status: 500 });
  }
}
