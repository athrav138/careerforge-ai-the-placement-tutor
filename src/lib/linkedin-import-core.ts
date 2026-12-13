import { readBoundedRequestBody } from "@/lib/bounded-request-body";
import type { LinkedInEducation, LinkedInExperience, LinkedInProfile, LinkedInSkill } from "@prisma/client";
import {
  normalizeDuplicateNames,
  resolveLinkedInCanonicalSkill,
  validateLinkedInImportPayload,
  type CanonicalSkillCandidate,
  type LinkedInImportEducation,
  type LinkedInImportExperience,
  type LinkedInImportPayload,
} from "@/lib/linkedin-import-contract";

const MAX_IMPORT_BYTES = 512 * 1024;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const normalize = (value: string) => value.normalize("NFKC").trim().toLocaleLowerCase("en");
const dateValue = (value?: string) => value ? new Date(`${value}T00:00:00.000Z`) : null;
const sameDate = (left: Date | null, right?: string) => (left?.toISOString().slice(0, 10) ?? null) === (right ?? null);
const sameValue = (left: unknown, right: unknown) => {
  if (left instanceof Date && right instanceof Date) return left.getTime() === right.getTime();
  if (Array.isArray(left) && Array.isArray(right)) return JSON.stringify(left) === JSON.stringify(right);
  return left === right;
};

export type LinkedInImportProfileSnapshot = Pick<LinkedInProfile,
  "id" | "profileUrl" | "name" | "headline" | "about" | "currentDesignation" | "location" | "industry" | "importSource" | "sourceReference" | "userReviewedAt" | "evidenceConfidence" | "lastImportedAt" | "importStatus" | "apiConnectionStatus"
> & {
  skills: Array<Pick<LinkedInSkill, "id" | "skillId" | "proficiency" | "endorsements" | "sourceType" | "sourceReference" | "userReviewedAt" | "verified" | "evidenceType" | "evidenceConfidence">>;
  experience: Array<Pick<LinkedInExperience, "id" | "company" | "title" | "startDate" | "employmentType" | "description" | "responsibilities" | "skillsUsed" | "location" | "endDate" | "isCurrent" | "sourceType" | "sourceReference" | "userReviewedAt" | "verified" | "evidenceType" | "evidenceConfidence">>;
  education: Array<Pick<LinkedInEducation, "id" | "institution" | "degree" | "field" | "startDate" | "endDate" | "grade" | "activities" | "description" | "sourceType" | "sourceReference" | "userReviewedAt" | "verified" | "evidenceType" | "evidenceConfidence">>;
};

type ImportProvenance = Pick<LinkedInSkill, "sourceType" | "sourceReference" | "userReviewedAt" | "verified" | "evidenceType" | "evidenceConfidence">;
export type LinkedInImportProfileCreate = Pick<LinkedInProfile, "profileUrl" | "name" | "headline" | "about" | "location" | "currentDesignation" | "industry" | "importSource" | "sourceReference" | "userReviewedAt" | "lastImportedAt" | "importStatus" | "apiConnectionStatus">;
export type LinkedInImportProfileUpdate = Pick<LinkedInProfile, "profileUrl" | "importSource" | "sourceReference" | "userReviewedAt" | "lastImportedAt" | "importStatus" | "apiConnectionStatus"> &
  Partial<Pick<LinkedInProfile, "name" | "headline" | "about" | "location" | "currentDesignation" | "industry">>;
export type LinkedInImportSkillUpdate = Partial<Pick<LinkedInSkill, "proficiency" | "endorsements">> & ImportProvenance;
export type LinkedInImportExperienceFields = Partial<Pick<LinkedInExperience, "employmentType" | "description" | "responsibilities" | "skillsUsed" | "location" | "startDate" | "endDate" | "isCurrent">> & ImportProvenance;
export type LinkedInImportEducationFields = Partial<Pick<LinkedInEducation, "degree" | "field" | "grade" | "activities" | "description" | "startDate" | "endDate">> & ImportProvenance;

/** Narrow transaction port used by the real Prisma adapter and deterministic local tests. */
export interface LinkedInImportTransaction {
  findProfile(studentProfileId: string): Promise<LinkedInImportProfileSnapshot | null>;
  upsertProfile(studentProfileId: string, create: LinkedInImportProfileCreate, update: LinkedInImportProfileUpdate): Promise<{ id: string }>;
  findCanonicalSkills(): Promise<CanonicalSkillCandidate[]>;
  createSkill(data: Pick<LinkedInSkill, "profileId" | "skillId" | "proficiency" | "endorsements"> & ImportProvenance): Promise<void>;
  updateSkill(id: string, data: LinkedInImportSkillUpdate): Promise<void>;
  createExperience(data: Pick<LinkedInExperience, "profileId" | "company" | "title" | "isCurrent"> & LinkedInImportExperienceFields): Promise<void>;
  updateExperience(id: string, data: LinkedInImportExperienceFields): Promise<void>;
  createEducation(data: Pick<LinkedInEducation, "profileId" | "institution"> & LinkedInImportEducationFields): Promise<void>;
  updateEducation(id: string, data: LinkedInImportEducationFields): Promise<void>;
}

export interface LinkedInImportPersistence {
  transaction<T>(
    operation: (transaction: LinkedInImportTransaction) => Promise<T>,
    options: { timeout: number; isolationLevel: "Serializable" },
  ): Promise<T>;
}

export function retryableLinkedInImportError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error &&
    (error.code === "P2034" || error.code === "P2002");
}

function unsupportedCategories(payload: Record<string, unknown>) {
  return (["projects", "certifications", "achievements", "publications", "posts"] as const)
    .filter((key) => Array.isArray(payload[key]) && (payload[key] as unknown[]).length > 0)
    .map((key) => ({ category: key, count: (payload[key] as unknown[]).length, reason: "Storage is planned for a later LinkedIn phase; this import did not save this category." }));
}

function experienceIdentityMatches(
  existing: { company: string; title: string; startDate: Date | null },
  incoming: LinkedInImportExperience,
) {
  return normalize(existing.company) === normalize(incoming.company) && normalize(existing.title) === normalize(incoming.title);
}

function educationIdentityMatches(
  existing: { institution: string; degree: string | null; field: string | null; startDate: Date | null },
  incoming: LinkedInImportEducation,
) {
  return normalize(existing.institution) === normalize(incoming.institution) &&
    (!incoming.degree || normalize(existing.degree ?? "") === normalize(incoming.degree)) &&
    (!incoming.field || normalize(existing.field ?? "") === normalize(incoming.field));
}

async function persistImportOnce(
  studentProfileId: string,
  data: LinkedInImportPayload,
  rawPayload: Record<string, unknown>,
  persistence: LinkedInImportPersistence,
) {
  const now = new Date();
  const uniqueSkills = normalizeDuplicateNames(data.skills ?? []);
  const categoriesNotSaved = unsupportedCategories(rawPayload);

  return persistence.transaction(async (tx) => {
    const current = await tx.findProfile(studentProfileId);
    const profile = await tx.upsertProfile(studentProfileId, {
      profileUrl: data.profileUrl,
      name: data.name ?? null,
      headline: data.headline ?? null,
      about: data.about ?? null,
      location: data.location ?? null,
      currentDesignation: data.currentDesignation ?? null,
      industry: data.industry ?? null,
      importSource: "USER_SUBMITTED",
      sourceReference: data.profileUrl,
      userReviewedAt: now,
      lastImportedAt: now,
      importStatus: "IMPORT_SUCCESS",
      apiConnectionStatus: "NOT_CONNECTED",
    }, {
      profileUrl: data.profileUrl,
      ...(data.name ? { name: data.name } : {}),
      ...(data.headline ? { headline: data.headline } : {}),
      ...(data.about ? { about: data.about } : {}),
      ...(data.location ? { location: data.location } : {}),
      ...(data.currentDesignation ? { currentDesignation: data.currentDesignation } : {}),
      ...(data.industry ? { industry: data.industry } : {}),
      importSource: "USER_SUBMITTED",
      sourceReference: data.profileUrl,
      userReviewedAt: now,
      lastImportedAt: now,
      importStatus: "IMPORT_SUCCESS",
      apiConnectionStatus: "NOT_CONNECTED",
    });

    let skillsCreated = 0;
    let skillsUpdated = 0;
    let skillsSkipped = uniqueSkills.skipped;
    let skillsRejected = 0;
    const unresolvedSkills: Array<{
      name: string;
      status: "UNMATCHED" | "AMBIGUOUS";
      candidates: Array<{ id: string; name: string }>;
    }> = [];
    if (uniqueSkills.items.length > 0) {
      const skillCandidates = await tx.findCanonicalSkills();
      for (const incoming of uniqueSkills.items) {
        const resolution = resolveLinkedInCanonicalSkill(incoming.name, skillCandidates);
        if (resolution.status !== "MATCHED") {
          skillsRejected += 1;
          unresolvedSkills.push({ name: incoming.name, status: resolution.status, candidates: resolution.candidates });
          continue;
        }
        const canonical = resolution.skill;
        const existing = current?.skills.find((item) => item.skillId === canonical.id);
        const provenance: ImportProvenance = {
          sourceType: "USER_SUBMITTED",
          sourceReference: data.profileUrl,
          userReviewedAt: now,
          verified: false,
          evidenceType: "SELF_REPORTED",
          evidenceConfidence: null,
        };
        if (existing) {
          const updates = {
            ...(incoming.proficiency ? { proficiency: incoming.proficiency } : {}),
            ...(incoming.endorsements !== undefined ? { endorsements: incoming.endorsements } : {}),
          };
          if (Object.entries(updates).every(([key, value]) => sameValue(existing[key as keyof typeof existing], value))) {
            skillsSkipped += 1;
            continue;
          }
          await tx.updateSkill(existing.id, { ...updates, ...provenance });
          skillsUpdated += 1;
        } else {
          await tx.createSkill({ profileId: profile.id, skillId: canonical.id, proficiency: incoming.proficiency ?? null, endorsements: incoming.endorsements ?? 0, ...provenance });
          skillsCreated += 1;
        }
      }
    }

    let experienceCreated = 0;
    let experienceUpdated = 0;
    let experienceSkipped = 0;
    const seenExperience = new Set<string>();
    for (const incoming of data.experience ?? []) {
      const incomingKey = `${normalize(incoming.company)}|${normalize(incoming.title)}|${incoming.startDate ?? ""}`;
      if (seenExperience.has(incomingKey)) {
        experienceSkipped += 1;
        continue;
      }
      seenExperience.add(incomingKey);
      const identityMatches = current?.experience.filter((item) => experienceIdentityMatches(item, incoming)) ?? [];
      const exact = incoming.startDate
        ? identityMatches.find((item) => sameDate(item.startDate, incoming.startDate)) ?? identityMatches.find((item) => item.startDate === null)
        : identityMatches.length === 1 ? identityMatches[0] : undefined;
      if (!exact && identityMatches.length > 1) {
        experienceSkipped += 1;
        continue;
      }
      const fields: LinkedInImportExperienceFields = {
        ...(incoming.employmentType ? { employmentType: incoming.employmentType } : {}),
        ...(incoming.description ? { description: incoming.description } : {}),
        ...(incoming.responsibilities ? { responsibilities: incoming.responsibilities } : {}),
        ...(incoming.skillsUsed?.length ? { skillsUsed: incoming.skillsUsed } : {}),
        ...(incoming.location ? { location: incoming.location } : {}),
        ...(incoming.startDate ? { startDate: dateValue(incoming.startDate) } : {}),
        ...(incoming.isCurrent === true ? { isCurrent: true, endDate: null } : incoming.isCurrent === false ? { isCurrent: false } : {}),
        ...(incoming.endDate ? { endDate: dateValue(incoming.endDate), isCurrent: false } : {}),
        sourceType: "USER_SUBMITTED",
        sourceReference: data.profileUrl,
        userReviewedAt: now,
        verified: false,
        evidenceType: "SELF_REPORTED",
        evidenceConfidence: null,
      };
      if (exact) {
        const changed = Object.entries(fields).some(([key, value]) =>
          !["sourceType", "sourceReference", "userReviewedAt", "verified", "evidenceType", "evidenceConfidence"].includes(key) &&
          !sameValue(exact[key as keyof typeof exact], value),
        );
        if (!changed) {
          experienceSkipped += 1;
          continue;
        }
        await tx.updateExperience(exact.id, fields);
        experienceUpdated += 1;
      } else {
        await tx.createExperience({
          profileId: profile.id,
          company: incoming.company,
          title: incoming.title,
          isCurrent: incoming.isCurrent ?? false,
          ...(incoming.startDate ? { startDate: dateValue(incoming.startDate) } : {}),
          ...(incoming.endDate ? { endDate: dateValue(incoming.endDate) } : {}),
          ...fields,
        });
        experienceCreated += 1;
      }
    }

    let educationCreated = 0;
    let educationUpdated = 0;
    let educationSkipped = 0;
    const seenEducation = new Set<string>();
    for (const incoming of data.education ?? []) {
      const incomingKey = `${normalize(incoming.institution)}|${normalize(incoming.degree ?? "")}|${normalize(incoming.field ?? "")}|${incoming.startDate ?? ""}`;
      if (seenEducation.has(incomingKey)) {
        educationSkipped += 1;
        continue;
      }
      seenEducation.add(incomingKey);
      const identityMatches = current?.education.filter((item) => educationIdentityMatches(item, incoming)) ?? [];
      const exact = incoming.startDate
        ? identityMatches.find((item) => sameDate(item.startDate, incoming.startDate)) ?? identityMatches.find((item) => item.startDate === null)
        : identityMatches.length === 1 ? identityMatches[0] : undefined;
      if (!exact && identityMatches.length > 1) {
        educationSkipped += 1;
        continue;
      }
      const fields: LinkedInImportEducationFields = {
        ...(incoming.degree ? { degree: incoming.degree } : {}),
        ...(incoming.field ? { field: incoming.field } : {}),
        ...(incoming.grade ? { grade: incoming.grade } : {}),
        ...(incoming.activities ? { activities: incoming.activities } : {}),
        ...(incoming.description ? { description: incoming.description } : {}),
        ...(incoming.startDate ? { startDate: dateValue(incoming.startDate) } : {}),
        ...(incoming.endDate ? { endDate: dateValue(incoming.endDate) } : {}),
        sourceType: "USER_SUBMITTED",
        sourceReference: data.profileUrl,
        userReviewedAt: now,
        verified: false,
        evidenceType: "SELF_REPORTED",
        evidenceConfidence: null,
      };
      if (exact) {
        const changed = Object.entries(fields).some(([key, value]) =>
          !["sourceType", "sourceReference", "userReviewedAt", "verified", "evidenceType", "evidenceConfidence"].includes(key) &&
          !sameValue(exact[key as keyof typeof exact], value),
        );
        if (!changed) {
          educationSkipped += 1;
          continue;
        }
        await tx.updateEducation(exact.id, fields);
        educationUpdated += 1;
      } else {
        await tx.createEducation({ profileId: profile.id, institution: incoming.institution, ...fields });
        educationCreated += 1;
      }
    }

    return {
      profileId: profile.id,
      source: "USER_SUBMITTED",
      apiConnectionStatus: "NOT_CONNECTED",
      importedAt: now.toISOString(),
      unresolvedSkills,
      counts: {
        profileFieldsUpdated: ([
          [current?.name ?? null, data.name],
          [current?.headline ?? null, data.headline],
          [current?.about ?? null, data.about],
          [current?.currentDesignation ?? null, data.currentDesignation],
          [current?.location ?? null, data.location],
          [current?.industry ?? null, data.industry],
        ] as const).filter(([existing, incoming]) => Boolean(incoming) && existing !== incoming).length,
        skills: { created: skillsCreated, updated: skillsUpdated, skipped: skillsSkipped, rejected: skillsRejected },
        experience: { created: experienceCreated, updated: experienceUpdated, skipped: experienceSkipped, rejected: 0 },
        education: { created: educationCreated, updated: educationUpdated, skipped: educationSkipped, rejected: 0 },
      },
      unsupportedCategories: categoriesNotSaved,
    };
  }, { timeout: 15000, isolationLevel: "Serializable" });
}

export async function persistLinkedInImport(
  studentProfileId: string,
  data: LinkedInImportPayload,
  rawPayload: Record<string, unknown>,
  persistence: LinkedInImportPersistence,
) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await persistImportOnce(studentProfileId, data, rawPayload, persistence);
    } catch (error) {
      if (!retryableLinkedInImportError(error) || attempt >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}

export function createLinkedInImportHandler(dependencies: {
  getStudentProfileId: () => Promise<string | null | undefined>;
  persistence: LinkedInImportPersistence;
}) {
  return async function handleImport(request: Request): Promise<Response> {
    try {
      const studentProfileId = await dependencies.getStudentProfileId();
      if (!studentProfileId) return Response.json({ error: "Authentication required." }, { status: 401 });

      let body: unknown;
      try {
        const bodyBytes = await readBoundedRequestBody(request, MAX_IMPORT_BYTES);
        if (!bodyBytes) return Response.json({ error: "Import is too large. Keep it under 512 KB." }, { status: 413 });
        body = JSON.parse(new TextDecoder().decode(bodyBytes));
      } catch {
        return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
      }
      const validated = validateLinkedInImportPayload(body);
      if (!validated.ok) return Response.json({ error: "Review the highlighted import fields.", issues: validated.issues }, { status: 400 });
      if (!isRecord(body)) {
        return Response.json({ error: "Review the highlighted import fields." }, { status: 400 });
      }

      const result = await persistLinkedInImport(studentProfileId, validated.data, body, dependencies.persistence);
      return Response.json({ success: true, ...result }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      const status = retryableLinkedInImportError(error) ? 409 : 500;
      return Response.json({ error: status === 409 ? "The profile changed during import. Review and try again." : "Failed to import LinkedIn profile." }, { status });
    }
  };
}
