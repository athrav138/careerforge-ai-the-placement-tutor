import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { isMissingSchemaError } from "@/lib/schema-compat";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const analysis = await getCurrentSkillGapAnalysis(user.studentProfileId);
    if (analysis?.careerRoleId && analysis.careerAnalysisId && !analysis.roleRequirementsAvailable) {
      return NextResponse.json({
        error: "This role's skill requirements cannot be loaded because the database schema is missing the role-skill mapping table.",
        code: "ROLE_SKILLS_UNAVAILABLE",
      }, { status: 503 });
    }
    return NextResponse.json({ analysis });
  } catch (error) {
    const code = isMissingSchemaError(error) ? "DATABASE_SCHEMA_INCOMPATIBLE" : "ANALYSIS_FAILED";
    console.error(JSON.stringify({ event: "skill_gap_load_failed", code }));
    return NextResponse.json({
      error: code === "DATABASE_SCHEMA_INCOMPATIBLE"
        ? "Skill gap analysis is unavailable because the database schema does not support this query."
        : "Unable to load skill analysis. Please retry.",
      code,
    }, { status: code === "DATABASE_SCHEMA_INCOMPATIBLE" ? 503 : 500 });
  }
}
