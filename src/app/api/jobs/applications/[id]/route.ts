import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { deleteApplication, updateApplication } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { id } = await context.params;
    if (!id || id.length > 64) {
      return NextResponse.json({ error: "Invalid application id." }, { status: 400 });
    }

    const parsed = await readBoundedJsonBody(request, 32 * 1024);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const body = parsed.data as Record<string, unknown>;

    const result = await updateApplication(user.studentProfileId, id, body);
    if (result.ok === false) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ id: result.id });
  } catch {
    return NextResponse.json({ error: "Unable to update application." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { id } = await context.params;
    if (!id || id.length > 64) {
      return NextResponse.json({ error: "Invalid application id." }, { status: 400 });
    }

    const result = await deleteApplication(user.studentProfileId, id);
    if (result.ok === false) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Unable to delete application." }, { status: 500 });
  }
}
