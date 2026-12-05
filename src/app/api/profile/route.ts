import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { parseUniqueSkillNames } from "@/lib/skill-normalization";
import { buildDeclaredSkillCreateData } from "@/lib/profile-skills";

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
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    if (new URL(request.url).searchParams.get("format") === "export") {
      const [account, profile] = await Promise.all([
        prisma.user.findUnique({ where: { id: user.id }, select: { name: true, email: true, createdAt: true } }),
        prisma.studentProfile.findUnique({
          where: { userId: user.id },
          select: {
            phone: true, location: true, college: true, degree: true, branch: true,
            graduationYear: true, cgpa: true, careerGoal: true, targetDomain: true,
            preferredDomain: true, preferredJobType: true, programmingLanguages: true,
            frameworks: true, databases: true, tools: true, certifications: true,
            projects: true, experience: true, github: true, linkedin: true, portfolio: true,
            mentorTone: true, recommendationFrequency: true, portfolioVisibility: true,
            createdAt: true, updatedAt: true,
            studentSkills: { select: { level: true, skill: { select: { name: true } } } },
            careerAnalyses: { orderBy: { createdAt: "desc" }, select: { matchPercentage: true, matchedSkills: true, missingSkills: true, recommendations: true, createdAt: true, careerRole: { select: { title: true } } } },
            skillGaps: { select: { currentLevel: true, requiredLevel: true, gapLevel: true, priority: true, currentScore: true, requiredScore: true, createdAt: true, skill: { select: { name: true } }, careerRole: { select: { title: true } } } },
            learningRoadmaps: { select: { title: true, description: true, status: true, progress: true, startDate: true, targetDate: true, tasks: { select: { title: true, description: true, category: true, difficulty: true, status: true, priority: true, dueDate: true, completedAt: true } } } },
            resumes: { select: { fileName: true, fileType: true, fileSize: true, extractedText: true, status: true, createdAt: true, analysis: { select: { atsScore: true, matchedSkills: true, missingSkills: true, detectedSkills: true, keywords: true, recommendations: true, educationSummary: true, experienceSummary: true, projectSummary: true } } } },
            aptitudeAttempts: { select: { category: true, difficulty: true, totalQuestions: true, correctAnswers: true, score: true, accuracy: true, timeTaken: true, createdAt: true } },
            assessmentAttempts: { select: { status: true, score: true, percentage: true, correctAnswers: true, incorrectAnswers: true, unanswered: true, startedAt: true, completedAt: true, assessment: { select: { title: true } }, answers: { select: { selectedAnswer: true, isCorrect: true, answeredAt: true, question: { select: { question: true } } } } } },
            interviewSessions: { select: { interviewType: true, difficulty: true, targetRole: true, score: true, technicalScore: true, hrScore: true, communicationScore: true, status: true, startedAt: true, completedAt: true, answers: { select: { questionText: true, answerText: true, evaluation: { select: { score: true, feedback: true, improvements: true } } } } } },
            projectRecommendations: { select: { relevanceScore: true, reason: true, status: true, repositoryUrl: true, demoUrl: true, summary: true, skillsDemonstrated: true, startedAt: true, completedAt: true, project: { select: { title: true } } } },
            readinessScores: { select: { overallScore: true, careerScore: true, skillScore: true, resumeScore: true, aptitudeScore: true, interviewScore: true, projectScore: true, roadmapProgress: true, githubScore: true, linkedinScore: true, createdAt: true } },
            mentorConversations: { select: { title: true, createdAt: true, updatedAt: true, messages: { select: { role: true, content: true, actions: true, createdAt: true } } } },
            careerActions: { select: { title: true, description: true, category: true, priority: true, reason: true, source: true, actionUrl: true, estimatedMinutes: true, completed: true, completedAt: true, createdAt: true } },
            githubConnection: { select: { username: true, scope: true, lastSyncedAt: true, isActive: true, repositories: { select: { name: true, fullName: true, description: true, url: true, primaryLanguage: true, stars: true, forks: true, topics: true, isPublic: true, createdAt: true, updatedAt: true, pushedAt: true } }, skillEvidence: { select: { repositoryIds: true, confidence: true, evidenceCount: true, lastAnalyzedAt: true, skill: { select: { name: true } } } } } },
            linkedinProfile: { select: { profileUrl: true, name: true, headline: true, about: true, location: true, lastSyncedAt: true, skills: { select: { proficiency: true, endorsements: true, skill: { select: { name: true } } } }, experience: { select: { company: true, title: true, description: true, location: true, startDate: true, endDate: true, isCurrent: true } }, education: { select: { institution: true, degree: true, field: true, startDate: true, endDate: true } } } },
          },
        }),
      ]);
      const response = NextResponse.json({ exportedAt: new Date().toISOString(), account, profile });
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
    const latestAnalysis = profile?.careerAnalyses[0] ?? null;
    const latestResumeAnalysis = profile?.resumes[0]?.analysis ?? null;
    const fit = latestAnalysis?.matchPercentage ?? null;
    const recommendations = latestAnalysis
      ? [{ role: latestAnalysis.careerRole.title, fit: latestAnalysis.matchPercentage, proof: `Based on your saved career analysis and ${latestAnalysis.matchedSkills.length} matched skills.` }]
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
              matchPercentage: latestAnalysis.matchPercentage,
              matchedSkills: latestAnalysis.matchedSkills,
              missingSkills: latestAnalysis.missingSkills,
              recommendations: latestAnalysis.recommendations,
            }
          : null,
      },
    });
  } catch {
    return NextResponse.json({ error: "Unable to load your profile." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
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
      const studentProfile = await tx.studentProfile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          phone: profile.phone || null,
          location: profile.location || null,
          college: profile.college,
          degree: profile.degree,
          branch: profile.branch || null,
          graduationYear,
          cgpa,
          careerGoal: profile.interests || null,
          targetDomain: profile.targetRole,
          preferredDomain: profile.preferredDomain || null,
          preferredJobType: profile.preferredJobType || null,
          programmingLanguages: profile.programmingLanguages || null,
          frameworks: profile.frameworks || null,
          databases: profile.databases || null,
          tools: profile.tools || null,
          certifications: profile.certifications || null,
          projects: profile.projects || null,
          experience: profile.experience || null,
          github: profile.github || null,
          linkedin: profile.linkedin || null,
          portfolio: profile.portfolio || null,
          targetCareerId: targetCareer?.id ?? null,
          profileCompletion: 100,
        },
        update: {
          phone: profile.phone || null,
          location: profile.location || null,
          college: profile.college,
          degree: profile.degree,
          branch: profile.branch || null,
          graduationYear,
          cgpa,
          careerGoal: profile.interests || null,
          targetDomain: profile.targetRole,
          preferredDomain: profile.preferredDomain || null,
          preferredJobType: profile.preferredJobType || null,
          programmingLanguages: profile.programmingLanguages || null,
          frameworks: profile.frameworks || null,
          databases: profile.databases || null,
          tools: profile.tools || null,
          certifications: profile.certifications || null,
          projects: profile.projects || null,
          experience: profile.experience || null,
          github: profile.github || null,
          linkedin: profile.linkedin || null,
          portfolio: profile.portfolio || null,
          targetCareerId: targetCareer?.id ?? null,
          profileCompletion: 100,
        },
      });

      const normalizedSkills = [...new Set(skills.map((name) => name.toLowerCase()))];
      await tx.skill.createMany({
        data: normalizedSkills.map((name) => ({ name, category: "GENERAL" })),
        skipDuplicates: true,
      });
      const skillRecords = await tx.skill.findMany({
        where: { name: { in: normalizedSkills } },
        select: { id: true, name: true },
      });
      if (skillRecords.length !== normalizedSkills.length) {
        throw new Error("Unable to resolve every declared profile skill.");
      }

      await tx.studentSkill.deleteMany({ where: { studentProfileId: studentProfile.id } });
      if (skillRecords.length > 0) {
        await tx.studentSkill.createMany({
          data: skillRecords.map((skill) => buildDeclaredSkillCreateData(studentProfile.id, skill.id)),
        });
      }
    }, { timeout: 30000 });

    return NextResponse.json({ message: "Profile saved successfully." });
  } catch {
    return NextResponse.json({ error: "Unable to save your profile." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return PUT(request);
}

const SETTINGS_VALUES = {
  mentorTone: ["SUPPORTIVE", "DIRECT", "DETAILED"],
  recommendationFrequency: ["DAILY", "WEEKLY", "MONTHLY"],
  portfolioVisibility: ["PRIVATE", "PUBLIC"],
} as const;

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
    if (keys.length !== 1 || !keys.every((key) => key in SETTINGS_VALUES)) {
      return NextResponse.json({ error: "Update one supported preference at a time." }, { status: 400 });
    }
    const key = keys[0] as keyof typeof SETTINGS_VALUES;
    const value = input[key];
    if (typeof value !== "string" || !(SETTINGS_VALUES[key] as readonly string[]).includes(value)) {
      return NextResponse.json({ error: "That preference value is not supported." }, { status: 400 });
    }
    const setting = { [key]: value };
    const saved = await prisma.studentProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...setting },
      update: setting,
      select: { mentorTone: true, recommendationFrequency: true, portfolioVisibility: true },
    });
    return NextResponse.json({ settings: saved });
  } catch {
    return NextResponse.json({ error: "Unable to save this preference right now." }, { status: 500 });
  }
}
