import { MENTOR_ACTION_TYPES, type MentorAction, type MentorResponse } from "@/lib/mentor/types";

export class MentorResponseParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MentorResponseParseError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validates untrusted model output. Actions are whitelisted twice: the type
 * must be a known mentor action type and the type+id pair must exactly match a
 * server-supplied candidate, so the model can never invent navigation targets.
 */
export function parseMentorResponse(value: unknown, candidates: MentorAction[]): MentorResponse {
  if (!isRecord(value) || typeof value.message !== "string" || !value.message.trim() || value.message.length > 8_000) {
    throw new MentorResponseParseError("Mentor returned an invalid response message.");
  }
  const rawActions = Array.isArray(value.actions) ? value.actions : [];
  if (rawActions.length > 3) throw new MentorResponseParseError("Mentor returned too many actions.");
  const actions = rawActions.flatMap((action) => {
    if (!isRecord(action) || typeof action.type !== "string" || typeof action.id !== "string") return [];
    if (!MENTOR_ACTION_TYPES.includes(action.type as (typeof MENTOR_ACTION_TYPES)[number])) return [];
    const candidate = candidates.find((item) => item.type === action.type && item.id === action.id);
    return candidate ? [candidate] : [];
  });
  return { message: value.message.trim(), actions: [...new Map(actions.map((action) => [action.id, action])).values()] };
}
