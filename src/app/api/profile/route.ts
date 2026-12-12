import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth-server";
import { careerHeadlineScore, normalizeCareerAnalysisArrays } from "@/lib/career-analysis-compat";
import { prisma } from "@/lib/prisma";
import { parseUniqueSkillNames } from "@/lib/skill-normalization";
import { resolveProfileSkillIds } from "@/lib/profile-skills";
import { isMissingSchemaError } from "@/lib/schema-compat";
import {
  PreferenceSchemaUnavailableError,
  isPreferenceKey,
  isValidPreferenceValue,
  updateSettingsPreference,
} from "@/lib/settings-preferences";
import { collectUserExportData } from "@/lib/data-export";

type ProfileInput = {
  phone?: string;
  location?: string;
  college?: string;
  degree?: string;
  branch?: string;
  year?: string;
  cgpa?: string;
  skills?: string;
  targetRole?: string;
  interests?: string;
  preferredDomain?: string;
  preferredJobType?: string;
  programmingLanguages?: string;
  frameworks?: string;
  databases?: string;
  tools?: string;
  certifications?: string;
  projects?: string;
  experience?: string;
  github?: string;
  linkedin?: string;
  portfolio?: string;
};

class ProfileSkillsUnavailableError extends Error {
  constructor(readonly missing: string[], readonly ambiguous: string[]) {
    super("Some profile skills could not be resolved to unique canonical skills.");
    this.name = "ProfileSkillsUnavailableError";
  }
}

function parseSkills(value: string) {
  return parseUniqueSkillNames(value);
}

function validateInput(body: ProfileInput) {
  if (Object.values(body).some((value) => value !== undefined && value !== null && typeof value !== "string")) {
    return { error: "Profile fields must be text values." };
  }
  const profile = {
    phone: body.phone?.trim() ?? "",
    location: body.location?.trim() ?? "",
    college: body.college?.trim() ?? "",
    degree: body.degree?.trim() ?? "",
    branch: body.branch?.trim() ?? "",
    year: body.year?.trim() ?? "",
    cgpa: body.cgpa?.trim() ?? "",
    skills: body.skills?.trim() ?? "",
    targetRole: body.targetRole?.trim() ?? "",
    interests: body.interests?.trim() ?? "",
    preferredDomain: body.preferredDomain?.trim() ?? "",
    preferredJobType: body.preferredJobType?.trim() ?? "",
    programmingLanguages: body.programmingLanguages?.trim() ?? "",
    frameworks: body.frameworks?.trim() ?? "",
    databases: body.databases?.trim() ?? "",
    tools: body.tools?.trim() ?? "",
    certifications: body.certifications?.trim() ?? "",
    projects: body.projects?.trim() ?? "",
    experience: body.experience?.trim() ?? "",
    github: body.github?.trim() ?? "",
    linkedin: body.linkedin?.trim() ?? "",
    portfolio: body.portfolio?.trim() ?? "",
  };
  const skills = parseSkills(profile.skills);
  const graduationYear = Number.parseInt(profile.year, 10);

  if (!profile.college || !profile.degree || !profile.year || !skills.length || !profile.targetRole) {
    return { error: "Please fill in your college, degree, year, skills, and target role." };
  }

  if (!/^\d{4}$/.test(profile.year) || !Number.isInteger(graduationYear) || graduationYear < 1900 || graduationYear > 2100) {
    return { error: "Please enter a valid graduation year." };
  }

  const cgpa = profile.cgpa ? Number.parseFloat(profile.cgpa) : null;
  if (cgpa !== null && (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 10)) {
    return { error: "CGPA must be a number between 0 and 10." };
  }

  return { profile, skills, graduationYear, cgpa };
}

async function getUser() {
  const user = await getCurrentUser();
  return user;
}

export async function GET(request: Request) {
  const requestId = randomUUID();
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    if (new URL(request.url).searchParams.get("format") === "export") {
      const exportData = await collectUserExportData(user.id, user.emailVerified);
      const response = NextResponse.json(exportData);
      response.headers.set("Content-Disposition", 'attachment; filename="careerforge-data-export.json"');
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }

    const profile = await prisma.studentProfile.findUnique({
      where: { userId: user.id },
      select: {
        college: true,
        phone: true,
        location: true,
        degree: true,
        branch: true,
        graduationYear: true,
        cgpa: true,
        careerGoal: true,
        targetDomain: true,
        preferredDomain: true,
        preferredJobType: true,
        programmingLanguages: true,
        frameworks: true,
        databases: true,
        tools: true,
        certifications: true,
        projects: true,
        experience: true,
        github: true,
        linkedin: true,
        portfolio: true,
        mentorTone: true,
        recommendationFrequency: true,
        portfolioVisibility: true,
        profileCompletion: true,
        targetCareer: { select: { id: true, title: true } },
        careerAnalyses: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            matchPercentage: true,
            evidenceMatchScore: true,
            declaredSkillCoverage: true,
            scoringVersion: true,
            matchedSkills: true,
            missingSkills: true,
            recommendations: true,
            careerRole: { select: { title: true } },
          },
        },
        resumes: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            analysis: {
              select: {
                atsScore: true,
              }
            }
          }
        },
        studentSkills: { select: { skill: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      },
    });

    const skills = profile?.studentSkills.map(({ skill }) => skill.name) ?? [];
    const targetRole = profile?.targetDomain ?? "";
    const latestAnalysisRecord = profile?.careerAnalyses[0] ?? null;
    const latestAnalysis = latestAnalysisRecord ? normalizeCareerAnalysisArrays(latestAnalysisRecord) : null;
    const latestResumeAnalysis = profile?.resumes[0]?.analysis ?? null;
    const headline = latestAnalysis ? careerHeadlineScore(latestAnalysis) : null;
    const fit = headline?.score ?? null;
    const recommendations = latestAnalysis && headline
      ? [{ role: latestAnalysis.careerRole.title, fit: headline.score, proof: headline.basis === "evidence"
          ? `Based on your saved evidence-based career analysis and ${latestAnalysis.matchedSkills.length} skills with profile evidence.`
          : `Based on your saved career analysis and ${latestAnalysis.matchedSkills.length} matched skills.` }]
      : [];

    return NextResponse.json({
      profile: {
        phone: profile?.phone ?? "",
        location: profile?.location ?? "",
        college: profile?.college ?? "",
        degree: profile?.degree ?? "",
        branch: profile?.branch ?? "",
        year: profile?.graduationYear?.toString() ?? "",
        cgpa: profile?.cgpa?.toString() ?? "",
        skills: skills.join(", "),
        targetRole,
        interests: profile?.careerGoal ?? "",
        preferredDomain: profile?.preferredDomain ?? "",
        preferredJobType: profile?.preferredJobType ?? "",
        programmingLanguages: profile?.programmingLanguages ?? "",
        frameworks: profile?.frameworks ?? "",
        databases: profile?.databases ?? "",
        tools: profile?.tools ?? "",
        certifications: profile?.certifications ?? "",
        projects: profile?.projects ?? "",
        experience: profile?.experience ?? "",
        github: profile?.github ?? "",
        linkedin: profile?.linkedin ?? "",
        portfolio: profile?.portfolio ?? "",
        settings: {
          mentorTone: profile?.mentorTone ?? "SUPPORTIVE",
          recommendationFrequency: profile?.recommendationFrequency ?? "WEEKLY",
          portfolioVisibility: profile?.portfolioVisibility ?? "PRIVATE",
        },
        targetCareerId: profile?.targetCareer?.id ?? "",
      },
      summary: {
        skills,
        skillCount: skills.length,
        careerFit: fit,
        profileComplete: (profile?.profileCompletion ?? 0) > 0,
        recommendations,
        resumeScore: latestResumeAnalysis?.atsScore ?? null,
        analysis: latestAnalysis
          ? {
              career: latestAnalysis.careerRole.title,
              matchPercentage: headline?.score ?? latestAnalysis.matchPercentage,
              matchScoreBasis: headline?.basis ?? "declared-coverage",
              matchedSkills: latestAnalysis.matchedSkills,
              missingSkills: latestAnalysis.missingSkills,
              recommendations: latestAnalysis.recommendations,
            }
          : null,
      },
    });
  } catch (error) {
    const code = isMissingSchemaError(error) ? "DATABASE_SCHEMA_INCOMPATIBLE" : "PROFILE_LOAD_FAILED";
    console.error(JSON.stringify({ event: "profile_load_failed", requestId, code }));
    return NextResponse.json({
      error: code === "DATABASE_SCHEMA_INCOMPATIBLE"
        ? "Your profile cannot be loaded because the database schema is missing a required field."
        : "Unable to load your profile. Please retry.",
      code,
      requestId,
    }, { status: code === "DATABASE_SCHEMA_INCOMPATIBLE" ? 503 : 500 });
  }
}

export async function PUT(request: Request) {
  const requestId = randomUUID();
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "A valid profile is required." }, { status: 400 });
    }
    const validated = validateInput(body as ProfileInput);
    if ("error" in validated) return NextResponse.json({ error: validated.error }, { status: 400 });

    const { profile, skills, graduationYear, cgpa } = validated;
    const targetCareer = profile.targetRole
      ? await prisma.careerRole.findFirst({ where: { title: { equals: profile.targetRole, mode: "insensitive" } }, select: { id: true } })
      : null;
    await prisma.$transaction(async (tx) => {
      const existingSkills = await tx.skill.findMany({ select: { id: true, name: true } });
      const resolution = resolveProfileSkillIds(skills, existingSkills);
      if (resolution.ambiguousNames.length || resolution.missingNames.length) {
        throw new ProfileSkillsUnavailableError(resolution.missingNames, resolution.ambiguousNames);
      }
      const skillIds = resolution.skillIds.filter((id): id is string => Boolean(id));

      // Use only columns present in the live legacy schema. Prisma's generated
      // client also selects newer optional columns that are not migrated yet.
      const profileRows = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO "StudentProfile" (
          "id", "userId", "phone", "location", "college", "degree", "branch",
          "graduationYear", "cgpa", "careerGoal", "targetDomain", "preferredDomain",
          "preferredJobType", "programmingLanguages", "frameworks", "databases", "tools",
          "certifications", "projects", "experience", "github", "linkedin", "portfolio",
          "targetCareerId", "profileCompletion", "updatedAt"
        ) VALUES (
          ${"profile-" + randomUUID()}, ${user.id}, ${profile.phone || null}, ${profile.location || null},
          ${profile.college}, ${profile.degree}, ${profile.branch || null}, ${graduationYear}, ${cgpa},
          ${profile.interests || null}, ${profile.targetRole}, ${profile.preferredDomain || null},
          ${profile.preferredJobType || null}, ${profile.programmingLanguages || null},
          ${profile.frameworks || null}, ${profile.databases || null}, ${profile.tools || null},
          ${profile.certifications || null}, ${profile.projects || null}, ${profile.experience || null},
          ${profile.github || null}, ${profile.linkedin || null}, ${profile.portfolio || null},
          ${targetCareer?.id ?? null}, 100, CURRENT_TIMESTAMP
        )
        ON CONFLICT ("userId") DO UPDATE SET
          "phone" = EXCLUDED."phone", "location" = EXCLUDED."location",
          "college" = EXCLUDED."college", "degree" = EXCLUDED."degree",
          "branch" = EXCLUDED."branch", "graduationYear" = EXCLUDED."graduationYear",
          "cgpa" = EXCLUDED."cgpa", "careerGoal" = EXCLUDED."careerGoal",
          "targetDomain" = EXCLUDED."targetDomain", "preferredDomain" = EXCLUDED."preferredDomain",
          "preferredJobType" = EXCLUDED."preferredJobType",
          "programmingLanguages" = EXCLUDED."programmingLanguages",
          "frameworks" = EXCLUDED."frameworks", "databases" = EXCLUDED."databases",
          "tools" = EXCLUDED."tools", "certifications" = EXCLUDED."certifications",
          "projects" = EXCLUDED."projects", "experience" = EXCLUDED."experience",
          "github" = EXCLUDED."github", "linkedin" = EXCLUDED."linkedin",
          "portfolio" = EXCLUDED."portfolio", "targetCareerId" = EXCLUDED."targetCareerId",
          "profileCompletion" = EXCLUDED."profileCompletion", "updatedAt" = CURRENT_TIMESTAMP
        RETURNING "id"
      `;
      const studentProfileId = profileRows[0]?.id;
      if (!studentProfileId) throw new Error("Unable to save the student profile.");

      await tx.$executeRaw`DELETE FROM "StudentSkill" WHERE "studentProfileId" = ${studentProfileId}`;
      const studentSkillValues = skillIds.map((skillId) => Prisma.sql`(${"profile-student-skill-" + randomUUID()}, ${studentProfileId}, ${skillId}, ${"UNASSESSED"}, CURRENT_TIMESTAMP)`);
      await tx.$executeRaw`INSERT INTO "StudentSkill" ("id", "studentProfileId", "skillId", "level", "updatedAt") VALUES ${Prisma.join(studentSkillValues)} ON CONFLICT ("studentProfileId", "skillId") DO NOTHING`;
    }, { timeout: 30000 });

    return NextResponse.json({ message: "Profile saved successfully." });
  } catch (error) {
    if (error instanceof ProfileSkillsUnavailableError) {
      return NextResponse.json({
        error: error.missing.length
          ? `These skills are not in the canonical skill catalog: ${error.missing.join(", ")}. Choose an existing catalog skill before saving.`
          : "Some skill names match multiple catalog skills. Ask support to resolve the catalog entries before saving.",
        code: error.missing.length ? "CANONICAL_SKILL_MISSING" : "CANONICAL_SKILL_AMBIGUOUS",
      }, { status: 400 });
    }
    const code = isMissingSchemaError(error) ? "DATABASE_SCHEMA_INCOMPATIBLE" : "PROFILE_SAVE_FAILED";
    console.error(JSON.stringify({ event: "profile_save_failed", requestId, code }));
    return NextResponse.json({
      error: code === "DATABASE_SCHEMA_INCOMPATIBLE"
        ? "Your profile could not be saved because the database schema does not support this operation."
        : "Unable to save your profile. Please retry.",
      code,
      requestId,
    }, { status: code === "DATABASE_SCHEMA_INCOMPATIBLE" ? 503 : 500 });
  }
}

export async function POST(request: Request) {
  return PUT(request);
}

export async function PATCH(request: Request) {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "A valid settings object is required." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);
    if (keys.length !== 1 || !keys.every(isPreferenceKey)) {
      return NextResponse.json({ error: "Update one supported preference at a time." }, { status: 400 });
    }
    const key = keys[0];
    const value = input[key];
    if (!isPreferenceKey(key) || !isValidPreferenceValue(key, value)) {
      return NextResponse.json({ error: "That preference value is not supported." }, { status: 400 });
    }
    const settings = await updateSettingsPreference(user.id, key, value);
    return NextResponse.json({ settings });
  } catch (error) {
    if (error instanceof PreferenceSchemaUnavailableError) {
      return NextResponse.json(
        { error: "Preferences cannot be saved because the database is missing the settings columns.", code: "DATABASE_SCHEMA_INCOMPATIBLE" },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: "Unable to save this preference right now." }, { status: 500 });
  }
}
