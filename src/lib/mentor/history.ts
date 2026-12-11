import type { MentorHistoryItem } from "@/lib/mentor/prompt";

export const MENTOR_HISTORY_WINDOW = 14;
const MAX_MESSAGE_CHARS = 1_500;
const MAX_TOPIC_CHARS = 140;

function truncate(value: string, maxLength: number) {
  const text = value.trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

/**
 * Selects the prompt-sized slice of a conversation. Long threads keep their
 * opening user message as the topic anchor plus the most recent messages, so
 * context is not silently lost without unbounded token growth.
 */
export function selectMentorHistory(
  messages: MentorHistoryItem[],
  conversationTitle: string | null | undefined,
  windowSize = MENTOR_HISTORY_WINDOW,
): { topic: string | null; items: MentorHistoryItem[] } {
  const cleaned = messages
    .map((message) => ({ role: message.role, content: truncate(message.content, MAX_MESSAGE_CHARS) }))
    .filter((message) => message.content.length > 0);
  const items = cleaned.slice(-Math.max(2, windowSize));
  const firstUserMessage = cleaned.find((message) => message.role === "USER")?.content ?? null;
  const topic = truncate(conversationTitle?.trim() || firstUserMessage || "", MAX_TOPIC_CHARS) || null;
  return { topic, items };
}
