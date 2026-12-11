import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { listOpportunities, type JobListFilters } from "@/lib/jobs";

export const dynamic = "force-dynamic";

const ALLOWED_SORT = new Set(["match", "recent", "company"]);

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const url = new URL(request.url);
  const sortParam = url.searchParams.get("sort");
  const filters: JobListFilters = {
    q: url.searchParams.get("q")?.slice(0, 120) || undefined,
    workMode: url.searchParams.get("workMode")?.slice(0, 40) || undefined,
    employmentType: url.searchParams.get("employmentType")?.slice(0, 40) || undefined,
    experienceLevel: url.searchParams.get("experienceLevel")?.slice(0, 40) || undefined,
    source: url.searchParams.get("source")?.slice(0, 40) || undefined,
    savedOnly: url.searchParams.get("saved") === "1",
    sort: sortParam && ALLOWED_SORT.has(sortParam) ? (sortParam as JobListFilters["sort"]) : "match",
  };

  try {
    const result = await listOpportunities(user.studentProfileId, filters);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Unable to list job opportunities:", error);
    return NextResponse.json({ error: "Unable to load opportunities." }, { status: 500 });
  }
}
