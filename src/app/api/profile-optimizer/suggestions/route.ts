import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { generateProfileOptimizerSuggestion, ProfileOptimizerAIError, type ProfileOptimizerSuggestionKind } from "@/lib/profile-optimizer-ai";

export const dynamic = "force-dynamic";

const KINDS = new Set<ProfileOptimizerSuggestionKind>(["headline", "summary", "skills", "project", "career-alignment"]);
const recentRequests = new Map<string, number>();

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function isKind(value: unknown): value is ProfileOptimizerSuggestionKind {
  return typeof value === "string" && KINDS.has(value as ProfileOptimizerSuggestionKind);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) return reply({ error: "Authentication required." }, 401);

  const now = Date.now();
  const rateKey = `${user.id}:profile-optimizer`;
  const lastRequest = recentRequests.get(rateKey) ?? 0;
  if (now - lastRequest < 20_000) return reply({ error: "Please wait before generating another suggestion." }, 429);
  recentRequests.set(rateKey, now);

  try {
    const parsed = await readBoundedJsonBody(request, 16 * 1024);
    if (parsed.ok === false) return reply({ error: parsed.error }, parsed.status);
    const body: unknown = parsed.data;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return reply({ error: "Invalid suggestion request." }, 400);
    }
    const input = body as Record<string, unknown>;
    if (!isKind(input.kind)) return reply({ error: "Unsupported suggestion type." }, 400);
    const projectId = typeof input.projectId === "string" ? input.projectId.trim().slice(0, 100) : undefined;
    const payload = await generateProfileOptimizerSuggestion(user.studentProfileId, {
      kind: input.kind,
      projectId: projectId || undefined,
    });
    return reply({ suggestion: payload });
  } catch (error) {
    if (error instanceof ProfileOptimizerAIError) {
      return reply({ error: error.message }, error.status);
    }
    console.error("Profile optimizer suggestion failed:", error);
    return reply({ error: "Unable to generate profile suggestions right now." }, 503);
  }
}
