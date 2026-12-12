import { prisma } from "@/lib/prisma";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { getSkillLearningPriorities } from "@/lib/skill-gap-analysis";
import { resolveSkills } from "@/lib/skill-resolver";
import { getAdaptiveLearningPlan } from "@/lib/adaptive-learning";
import { withStudentRoadmapLock } from "@/lib/roadmap-writes";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import {
  existingTaskKeys,
  formatResourceLine,
  rankResources,
  taskKeyFor,
  topoOrderGaps,
  type PrerequisiteEdge,
  type ResourceMeta,
} from "@/lib/roadmap-planning";

// ─── Constants ────────────────────────────────────────────────────────────────

export const ROADMAP_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED"] as const;
export type RoadmapStatus = (typeof ROADMAP_STATUSES)[number];

export type TaskSource = "CAREER_GAP" | "APTITUDE_WEAK" | "RESUME_GAP";
export type TaskPriority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GapEntry {
  skillName: string;      // normalised lowercase
  skillId?: string;
  assessmentNeeded?: boolean;
  projectEvidenceNeeded?: boolean;
  source: TaskSource;
  priority: TaskPriority;
  accuracy?: number;      // only for aptitude entries
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function aptitudePriority(accuracy: number): TaskPriority {
  if (accuracy < 40) return "CRITICAL";
  if (accuracy < 60) return "HIGH";
  if (accuracy < 70) return "MEDIUM";
  return "LOW";
}

/**
 * Merge gap entries by skill name, keeping the highest-priority source.
 * If a skill appears in both APTITUDE_WEAK and CAREER_GAP, the task gets
 * the higher of the two priorities and the source stays APTITUDE_WEAK
 * (more specific evidence wins).
 */
function mergeGaps(entries: GapEntry[]): GapEntry[] {
  const priorityRank: Record<TaskPriority, number> = {
    CRITICAL: 4,
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
  };

  const sourceRank: Record<TaskSource, number> = {
    APTITUDE_WEAK: 3,
    CAREER_GAP: 2,
    RESUME_GAP: 1,
  };

  const map = new Map<string, GapEntry>();

  for (const entry of entries) {
    const existing = map.get(entry.skillName);
    if (!existing) {
      map.set(entry.skillName, { ...entry });
      continue;
    }
    // Keep the higher-ranked source; keep the higher priority
    const betterSource =
      sourceRank[entry.source] > sourceRank[existing.source] ? entry.source : existing.source;
    const betterPriority =
      priorityRank[entry.priority] > priorityRank[existing.priority]
        ? entry.priority
        : existing.priority;
    map.set(entry.skillName, {
      ...existing,
      skillId: existing.skillId ?? entry.skillId,
      assessmentNeeded: existing.assessmentNeeded || entry.assessmentNeeded,
      projectEvidenceNeeded: existing.projectEvidenceNeeded || entry.projectEvidenceNeeded,
      source: betterSource,
      priority: betterPriority,
    });
  }

  // Sort: CRITICAL first, then HIGH, MEDIUM, LOW
  return [...map.values()].sort(
    (a, b) => priorityRank[b.priority] - priorityRank[a.priority]
  );
}

type RoadmapTaskSpec = {
  title: string;
  description: string;
  category: string;
  difficulty: string;
  estimatedMinutes: number;
  source: TaskSource;
  priority: TaskPriority;
  skillId: string | undefined;
  completionCriteria?: string;
};

function tasksForGap(
  gap: GapEntry,
  careerTitle: string,
  resources: ResourceMeta[] = [],
): RoadmapTaskSpec[] {
  const skill = gap.skillName;

  const withResources = (tasks: RoadmapTaskSpec[]): RoadmapTaskSpec[] => {
    const enriched = [...tasks];
    if (!gap.assessmentNeeded && gap.projectEvidenceNeeded) enriched.push({
      title: `Demonstrate ${skill} in a project`,
      description: `Your assessment confirms some ${skill} proficiency, but no completed project evidence is linked to it. Build a portfolio example and add the skill to the project. Browse projects filtered for this skill in the Projects area.`,
      category: "PROJECT",
      difficulty: "MEDIUM",
      estimatedMinutes: 120,
      source: gap.source,
      priority: gap.priority,
      skillId: gap.skillId,
      completionCriteria: `Complete a project demonstrating ${skill} and link it as portfolio evidence.`,
    });
    if (!gap.assessmentNeeded && resources.length > 0) enriched.push({
        title: `Study resources: ${skill}`,
        description: `Curated learning resources for ${skill}:\n${resources.map(formatResourceLine).join("\n")}`,
        category: "READING",
        difficulty: "MEDIUM",
        estimatedMinutes: 30,
        source: gap.source,
        priority: gap.priority,
        skillId: gap.skillId,
        completionCriteria: `Review the listed ${skill} resources and apply one concept in practice.`,
      });
    return enriched;
  };

  if (gap.assessmentNeeded) {
    return [{
      title: `Assess your ${skill} proficiency`,
      description: `The selected career requires ${skill}, but no assessment evidence is available. Measure your current level before treating it as a confirmed skill gap.`,
      category: "PRACTICE",
      difficulty: "EASY",
      estimatedMinutes: 30,
      source: gap.source,
      priority: gap.priority,
      skillId: gap.skillId,
      completionCriteria: `Complete a skill assessment measuring ${skill}; the result becomes assessed evidence.`,
    }];
  }

  // For CRITICAL/HIGH aptitude weaknesses, lead with targeted practice
  if (gap.source === "APTITUDE_WEAK" && (gap.priority === "CRITICAL" || gap.priority === "HIGH")) {
    return withResources([
      {
        title: `Learn the fundamentals: ${skill}`,
        description: `Your aptitude assessment showed a gap in ${skill}. Start with the core concepts.`,
        category: "SKILL",
        difficulty: "EASY",
        estimatedMinutes: 90,
        source: gap.source,
        priority: gap.priority,
        skillId: gap.skillId,
        completionCriteria: `Finish the ${skill} fundamentals activity, then reassess to confirm progress.`,
      },
      {
        title: `Practice exercises: ${skill}`,
        description: `Reinforce your understanding of ${skill} with focused problem-solving practice.`,
        category: "PRACTICE",
        difficulty: "MEDIUM",
        estimatedMinutes: 120,
        source: gap.source,
        priority: gap.priority,
        skillId: gap.skillId,
        completionCriteria: `Complete the ${skill} practice set; reassessment updates your measured proficiency.`,
      },
    ]);
  }

  // Default: learn → practice → project
  return withResources([
    {
      title: `Learn the fundamentals: ${skill}`,
      description: `Work on ${skill} to improve your readiness for ${careerTitle}.`,
      category: "SKILL",
      difficulty: "EASY",
      estimatedMinutes: 90,
      source: gap.source,
      priority: gap.priority,
      skillId: gap.skillId,
      completionCriteria: `Finish the ${skill} fundamentals activity, then reassess to confirm progress.`,
    },
    {
      title: `Practice with a guided exercise: ${skill}`,
      description: `Apply your ${skill} knowledge through structured exercises.`,
      category: "PRACTICE",
      difficulty: "MEDIUM",
      estimatedMinutes: 120,
      source: gap.source,
      priority: gap.priority,
      skillId: gap.skillId,
      completionCriteria: `Complete the guided ${skill} exercise; reassessment updates your measured proficiency.`,
    },
    {
      title: `Build a portfolio example: ${skill}`,
      description: `Create a small project showcasing your ${skill} ability for ${careerTitle} roles.`,
      category: "PROJECT",
      difficulty: "HARD",
      estimatedMinutes: 180,
      source: gap.source,
      priority: gap.priority,
      skillId: gap.skillId,
      completionCriteria: `Ship a ${skill} project and link it as demonstrated evidence for ${careerTitle}.`,
    },
  ]);
}

// ─── Public: recalculate progress ────────────────────────────────────────────

export async function recalculateRoadmap(roadmapId: string) {
  const tasks = await prisma.roadmapTask.findMany({
    where: { roadmapId },
    select: { status: true },
  });
  const completed = tasks.filter((t) => t.status === "COMPLETED").length;
  const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  const status: RoadmapStatus =
    progress === 100 ? "COMPLETED" : progress > 0 ? "IN_PROGRESS" : "NOT_STARTED";

  return prisma.learningRoadmap.update({
    where: { id: roadmapId },
    data: { progress, status },
  });
}

// ─── Public: get roadmap ──────────────────────────────────────────────────────

export async function getStudentRoadmap(studentProfileId: string, careerRoleId?: string) {
  return prisma.learningRoadmap.findFirst({
    where: { studentProfileId, ...(careerRoleId ? { careerRoleId } : {}) },
    orderBy: { updatedAt: "desc" },
    include: {
      careerRole: { select: { id: true, title: true } },
      tasks: { orderBy: [{ priority: "desc" }, { createdAt: "asc" }] },
    },
  });
}

// ─── Public: collect unified gaps ────────────────────────────────────────────

export async function collectUnifiedGaps(studentProfileId: string): Promise<GapEntry[]> {
  const entries: GapEntry[] = [];

  // 1. Current role requirements use the shared proficiency/gap/priority service.
  const currentSkillAnalysis = await getCurrentSkillGapAnalysis(studentProfileId);
  const roleSkillIds = new Set<string>();
  for (const skill of currentSkillAnalysis ? getSkillLearningPriorities(currentSkillAnalysis.result) : []) {
    roleSkillIds.add(skill.skillId);
    entries.push({
      skillName: normalize(skill.name),
      skillId: skill.skillId,
      source: "CAREER_GAP",
      priority: skill.priority === "ASSESSMENT_NEEDED" ? "HIGH" : skill.priority,
      assessmentNeeded: skill.priority === "ASSESSMENT_NEEDED",
      projectEvidenceNeeded: skill.evidenceStatus === "ASSESSED",
    });
  }

  // 2. Aptitude weak skills (CRITICAL + WEAK + DEVELOPING)
  const skillPerformances = await prisma.skillPerformance.findMany({
    where: {
      studentProfileId,
      classification: { in: ["CRITICAL", "WEAK", "DEVELOPING"] },
    },
    include: { skill: { select: { name: true } } },
    orderBy: { accuracy: "asc" },
  });

  for (const sp of skillPerformances) {
    if (roleSkillIds.has(sp.skillId)) continue;
    const name = normalize(sp.skill.name);
    if (name) {
      entries.push({
        skillName: name,
        source: "APTITUDE_WEAK",
        priority: aptitudePriority(sp.accuracy),
        accuracy: sp.accuracy,
      });
    }
  }

  // 3. Resume gaps (from latest resume analysis)
  const latestResume = await prisma.resume.findFirst({
    where: { studentProfileId, status: "ANALYZED" },
    orderBy: { createdAt: "desc" },
    include: { analysis: { select: { missingSkills: true } } },
  });

  const resumeMissing = latestResume?.analysis?.missingSkills ?? [];
  for (const skill of resumeMissing) {
    const name = normalize(skill);
    if (name) entries.push({ skillName: name, source: "RESUME_GAP", priority: "LOW" });
  }

  return mergeGaps(entries);
}

/**
 * Attach canonical skillIds to gaps that only have names, order gaps so
 * KB prerequisites precede dependents, and load ranked learning resources.
 * Gap content itself still comes exclusively from the shared skill-gap
 * service — this only sequences and annotates it.
 */
async function prepareGapsForRoadmap(gaps: GapEntry[]) {
  const unresolved = gaps.filter((gap) => !gap.skillId);
  if (unresolved.length) {
    try {
      const resolved = await resolveSkills(unresolved.map((gap) => gap.skillName));
      unresolved.forEach((gap, index) => {
        const match = resolved[index];
        if (match) gap.skillId = match.id;
      });
    } catch (error) {
      if (!isMissingSchemaError(error)) throw error;
      warnLegacyFallback("roadmap/skill-resolve", error);
      // aliases column may not exist before the KB migration — keep name-only gaps.
    }
  }

  const seedIds = [...new Set(gaps.map((gap) => gap.skillId).filter((id): id is string => !!id))];

  // KB tables (SkillRelation/LearningResource) may not exist on databases
  // where the career-intelligence migration has not been applied — degrade
  // to unordered gaps with no resource tasks instead of failing.
  let edges: PrerequisiteEdge[] = [];
  let resourcesBySkill = new Map<string, ResourceMeta[]>();
  try {
    // Walk PREREQUISITE edges (fromSkill requires toSkill) transitively so a
    // prerequisite-of-a-prerequisite still orders correctly within the gap set.
    const seenEdges = new Set<string>();
    const seenNodes = new Set<string>(seedIds);
    let frontier = seedIds;
    for (let depth = 0; depth < 4 && frontier.length > 0; depth++) {
      const relations = await prisma.skillRelation.findMany({
        where: { type: "PREREQUISITE", fromSkillId: { in: frontier } },
        select: { fromSkillId: true, toSkillId: true },
      });
      const next: string[] = [];
      for (const rel of relations) {
        const edgeKey = `${rel.fromSkillId}->${rel.toSkillId}`;
        if (!seenEdges.has(edgeKey)) {
          seenEdges.add(edgeKey);
          edges.push({ dependentId: rel.fromSkillId, prerequisiteId: rel.toSkillId });
        }
        if (!seenNodes.has(rel.toSkillId)) {
          seenNodes.add(rel.toSkillId);
          next.push(rel.toSkillId);
        }
      }
      frontier = next;
    }

    const relevantSkillIds = seedIds;
    const relevantSkillIdSet = new Set(relevantSkillIds);
    const allResources = relevantSkillIds.length > 0
      ? await prisma.learningResource.findMany({
          where: { skills: { some: { id: { in: relevantSkillIds } } } },
          select: {
            title: true,
            url: true,
            provider: true,
            type: true,
            difficulty: true,
            language: true,
            isFree: true,
            source: true,
            verificationStatus: true,
            skills: { where: { id: { in: relevantSkillIds } }, select: { id: true } },
          },
        })
      : [];
    for (const resource of allResources) {
      const meta: ResourceMeta = {
        title: resource.title,
        url: resource.url,
        provider: resource.provider,
        type: resource.type,
        difficulty: resource.difficulty,
        language: resource.language,
        isFree: resource.isFree,
        source: resource.source,
        verificationStatus: resource.verificationStatus,
      };
      for (const skill of resource.skills) {
        if (!relevantSkillIdSet.has(skill.id)) continue;
        const list = resourcesBySkill.get(skill.id) ?? [];
        list.push(meta);
        resourcesBySkill.set(skill.id, list);
      }
    }
    for (const [skillId, list] of resourcesBySkill) {
      resourcesBySkill.set(skillId, rankResources(list).slice(0, 2));
    }
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("roadmap/knowledge-base", error);
    edges = [];
    resourcesBySkill = new Map();
  }

  return {
    ordered: topoOrderGaps(gaps, edges),
    resourcesFor: (skillId: string | undefined) => (skillId ? resourcesBySkill.get(skillId) ?? [] : []),
  };
}

// ─── Public: generate / refresh roadmap ──────────────────────────────────────

export async function generateRoadmap(studentProfileId: string) {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetCareer: { select: { id: true, title: true } },
    },
  });

  const career = profile?.targetCareer;
  const analysis = career ? await prisma.careerAnalysis.findFirst({
    where: { studentProfileId, careerRoleId: career.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  }) : null;
  if (!profile || !career || !analysis) {
    return null;
  }

  const gaps = await collectUnifiedGaps(studentProfileId);

  // If there are no gaps at all, create a "ready" roadmap
  if (gaps.length === 0) {
    const existing = await prisma.learningRoadmap.findFirst({
      where: { studentProfileId, careerRoleId: career.id },
      orderBy: { updatedAt: "desc" },
    });
    if (existing) return getStudentRoadmap(studentProfileId, career.id);
    // Locked create: recheck inside the per-student transaction so two
    // concurrent generations cannot both insert a roadmap.
    return withStudentRoadmapLock(studentProfileId, async (tx) => {
      const raced = await tx.learningRoadmap.findFirst({
        where: { studentProfileId, careerRoleId: career.id },
        orderBy: { updatedAt: "desc" },
      });
      if (raced) return getStudentRoadmap(studentProfileId, career.id);
      return tx.learningRoadmap.create({
        data: {
          studentProfileId,
          careerRoleId: career.id,
          title: `${career.title} readiness roadmap`,
          description:
            "Your current skills cover the requirements for this role. Keep practising through projects and interviews.",
          progress: 100,
          status: "COMPLETED",
        },
        include: {
          careerRole: { select: { id: true, title: true } },
          tasks: true,
        },
      });
    });
  }

  const existing = await prisma.learningRoadmap.findFirst({
    where: { studentProfileId, careerRoleId: career.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
  });

  if (existing) {
    // Roadmap already exists — return it without overwriting completed tasks
    return getStudentRoadmap(studentProfileId, career.id);
  }

  // Create a brand-new roadmap with tasks from all gap sources,
  // sequenced by KB prerequisites and annotated with learning resources.
  const { ordered, resourcesFor } = await prepareGapsForRoadmap(gaps);
  const taskData = ordered.flatMap((gap) => tasksForGap(gap, career.title, resourcesFor(gap.skillId)));

  // Locked create with recheck: concurrent generations serialize on the
  // student lock and the loser returns the winner's roadmap.
  return withStudentRoadmapLock(studentProfileId, async (tx) => {
    const raced = await tx.learningRoadmap.findFirst({
      where: { studentProfileId, careerRoleId: career.id },
      orderBy: { updatedAt: "desc" },
      select: { id: true },
    });
    if (raced) return getStudentRoadmap(studentProfileId, career.id);
    return tx.learningRoadmap.create({
      data: {
        studentProfileId,
        careerRoleId: career.id,
        title: `${career.title} personalised roadmap`,
        description:
          "A prioritised learning plan built from your career analysis, aptitude performance, and resume gaps.",
        tasks: { create: taskData },
      },
      include: {
        careerRole: { select: { id: true, title: true } },
        tasks: { orderBy: [{ priority: "desc" }, { createdAt: "asc" }] },
      },
    });
  });
}

/**
 * Refresh an existing roadmap: inject new tasks from aptitude weak skills
 * and resume gaps that do not already have a corresponding NOT_STARTED task.
 * Completed tasks are left untouched.
 */
export async function refreshRoadmapWithNewGaps(studentProfileId: string) {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetCareer: { select: { id: true, title: true } },
    },
  });
  const career = profile?.targetCareer;
  const latestAnalysis = career ? await prisma.careerAnalysis.findFirst({
    where: { studentProfileId, careerRoleId: career.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  }) : null;
  if (!career || !latestAnalysis) return null;

  const roadmap = await prisma.learningRoadmap.findFirst({
    where: { studentProfileId, careerRoleId: career.id },
    orderBy: { updatedAt: "desc" },
    include: {
      tasks: { select: { title: true, status: true, source: true, category: true, skillId: true } },
    },
  });
  if (!roadmap) return null;

  const gaps = await collectUnifiedGaps(studentProfileId);
  const { ordered, resourcesFor } = await prepareGapsForRoadmap(gaps);

  // Dedupe on (skillId, category) when available, else normalised title —
  // completed/in-progress tasks are never duplicated or reset.
  const newTaskData = [];
  for (const gap of ordered) {
    const candidateTasks = tasksForGap(gap, career.title, resourcesFor(gap.skillId));
    for (const task of candidateTasks) {
      newTaskData.push({ ...task, roadmapId: roadmap.id });
    }
  }

  await prisma.$transaction(async (tx) => {
    // Serialize refreshes per student, then recheck against the latest task
    // set so repeated and concurrent events cannot insert duplicates.
    await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${studentProfileId} FOR UPDATE`;
    const currentRoadmap = await tx.learningRoadmap.findUnique({
      where: { id: roadmap.id },
      select: { id: true, tasks: { select: { title: true, status: true, source: true, category: true, skillId: true } } },
    });
    if (!currentRoadmap) return;
    const existingKeys = existingTaskKeys(currentRoadmap.tasks);
    const deduped = [];
    for (const task of newTaskData) {
      const keys = taskKeyFor(task.skillId, task.category, task.title);
      if (keys.some((key) => existingKeys.has(key))) continue;
      keys.forEach((key) => existingKeys.add(key));
      deduped.push(task);
    }
    if (deduped.length) await tx.roadmapTask.createMany({ data: deduped });
  }, { maxWait: 10_000, timeout: 30_000 });
  await recalculateRoadmap(roadmap.id);
  await syncStaleEvidenceFlags(roadmap.id, studentProfileId);
  return getStudentRoadmap(studentProfileId, career.id);
}

/**
 * Phase 21D — flag tasks whose linked skill evidence has gone stale.
 * Stale evidence never penalizes progress: tasks are marked NEEDS_REVIEW so
 * the student knows revalidation is worthwhile, and the flag clears
 * automatically once fresh evidence arrives. VERIFIED tasks are untouched.
 */
async function syncStaleEvidenceFlags(roadmapId: string, studentProfileId: string) {
  try {
    const plan = await getAdaptiveLearningPlan(studentProfileId);
    const staleSkillIds = (plan?.priorities ?? [])
      .filter((priority) => priority.evidenceStale)
      .map((priority) => priority.skillId);

    await prisma.roadmapTask.updateMany({
      where: {
        roadmapId,
        skillId: { in: staleSkillIds },
        verificationState: { not: "VERIFIED" },
      },
      data: { verificationState: "NEEDS_REVIEW" },
    });
    await prisma.roadmapTask.updateMany({
      where: {
        roadmapId,
        verificationState: "NEEDS_REVIEW",
        OR: [{ skillId: null }, { skillId: { notIn: staleSkillIds } }],
      },
      data: { verificationState: null },
    });
  } catch (error) {
    // Adaptive-plan inputs may be unavailable on legacy schemas — never
    // block roadmap refresh on review-flag sync.
    warnLegacyFallback("roadmap/stale-evidence-sync", error);
  }
}
