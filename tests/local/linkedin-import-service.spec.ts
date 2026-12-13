import { expect, test } from "@playwright/test";
import {
  createLinkedInImportHandler,
  type LinkedInImportPersistence,
  type LinkedInImportProfileSnapshot,
  type LinkedInImportTransaction,
} from "../../src/lib/linkedin-import-core";

const profileUrl = "https://www.linkedin.com/in/student-one";

function profile(id: string, name: string | null = "Existing Name"): LinkedInImportProfileSnapshot {
  return {
    id,
    profileUrl,
    name,
    headline: "Existing headline",
    about: "Existing about",
    currentDesignation: "Existing role",
    location: "Existing location",
    industry: "Existing industry",
    importSource: "USER_SUBMITTED",
    sourceReference: profileUrl,
    userReviewedAt: null,
    evidenceConfidence: null,
    lastImportedAt: null,
    importStatus: "IMPORT_SUCCESS",
    apiConnectionStatus: "NOT_CONNECTED",
    skills: [{
      id: "skill-association-1",
      skillId: "typescript",
      proficiency: "ADVANCED",
      endorsements: 4,
      sourceType: "USER_SUBMITTED",
      sourceReference: profileUrl,
      userReviewedAt: null,
      verified: false,
      evidenceType: "SELF_REPORTED",
      evidenceConfidence: null,
    }],
    experience: [{
      id: "experience-1",
      company: "Existing Company",
      title: "Existing Role",
      startDate: null,
      employmentType: null,
      description: "Existing description",
      responsibilities: null,
      skillsUsed: [],
      location: null,
      endDate: null,
      isCurrent: true,
      sourceType: "USER_SUBMITTED",
      sourceReference: profileUrl,
      userReviewedAt: null,
      verified: false,
      evidenceType: "SELF_REPORTED",
      evidenceConfidence: null,
    }],
    education: [{
      id: "education-1",
      institution: "Existing University",
      degree: null,
      field: null,
      startDate: null,
      endDate: null,
      grade: null,
      activities: null,
      description: null,
      sourceType: "USER_SUBMITTED",
      sourceReference: profileUrl,
      userReviewedAt: null,
      verified: false,
      evidenceType: "SELF_REPORTED",
      evidenceConfidence: null,
    }],
  };
}

function memoryPersistence(seed: LinkedInImportProfileSnapshot | null) {
  let saved = seed;
  let failEducationCreate = false;
  let transactionCount = 0;
  let conflictsRemaining = 0;
  let experienceCreates = 0;
  let educationCreates = 0;
  let skillWrites = 0;
  const skillCandidates = [
    { id: "typescript", name: "TypeScript", aliases: [] },
    { id: "js-a", name: "JavaScript A", aliases: ["JS"] },
    { id: "js-b", name: "JavaScript B", aliases: ["js"] },
  ];

  const persistence: LinkedInImportPersistence = {
    transaction: async <T>(operation: (tx: LinkedInImportTransaction) => Promise<T>) => {
      transactionCount += 1;
      if (conflictsRemaining > 0) {
        conflictsRemaining -= 1;
        throw Object.assign(new Error("simulated serializable conflict"), { code: "P2034" });
      }
      const draft = saved ? structuredClone(saved) : null;
      const tx: LinkedInImportTransaction = {
        findProfile: async (studentProfileId) => studentProfileId === "student-1" ? draft : null,
        upsertProfile: async (studentProfileId, create, update) => {
          if (studentProfileId !== "student-1") throw new Error("Unexpected owner");
          if (!draft) {
            saved = {
              ...create,
              id: "profile-created",
              evidenceConfidence: null,
              skills: [],
              experience: [],
              education: [],
            };
          } else {
            saved = { ...draft, ...update };
          }
          return { id: saved.id };
        },
        findCanonicalSkills: async () => skillCandidates,
        createSkill: async () => { skillWrites += 1; },
        updateSkill: async () => { skillWrites += 1; },
        createExperience: async () => { experienceCreates += 1; },
        updateExperience: async () => undefined,
        createEducation: async () => {
          educationCreates += 1;
          if (failEducationCreate) throw new Error("simulated child write failure");
        },
        updateEducation: async () => undefined,
      };
      try {
        return await operation(tx);
      } catch (error) {
        saved = draft;
        throw error;
      }
    },
  };

  return {
    persistence,
    get saved() { return saved; },
    get transactionCount() { return transactionCount; },
    get experienceCreates() { return experienceCreates; },
    get educationCreates() { return educationCreates; },
    get skillWrites() { return skillWrites; },
    failNextEducationCreate() { failEducationCreate = true; },
    simulateSerializationConflict() { conflictsRemaining += 1; },
  };
}

function handlerFor(
  persistence: LinkedInImportPersistence,
  studentProfileId: string | null = "student-1",
) {
  return createLinkedInImportHandler({
    getStudentProfileId: async () => studentProfileId,
    persistence,
  });
}

const request = (payload: object) => new Request("http://localhost/api/linkedin/import", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});

test.describe("LinkedIn import persistence boundary", () => {
  test("partial, omitted, and blank profile fields preserve saved values", async () => {
    const store = memoryPersistence(profile("profile-1"));
    const response = await handlerFor(store.persistence)(request({ profileUrl, name: "", headline: "New headline" }));

    expect(response.status).toBe(200);
    expect(store.saved).toMatchObject({ name: "Existing Name", headline: "New headline", about: "Existing about", location: "Existing location" });
  });

  test("omitted child collections preserve existing skill associations and do not delete children", async () => {
    const store = memoryPersistence(profile("profile-1"));
    const response = await handlerFor(store.persistence)(request({ profileUrl, name: "Updated Name" }));

    expect(response.status).toBe(200);
    expect(store.saved?.skills).toHaveLength(1);
    expect(store.saved?.skills[0].id).toBe("skill-association-1");
    expect(store.saved?.experience.map((item) => item.id)).toEqual(["experience-1"]);
    expect(store.saved?.education.map((item) => item.id)).toEqual(["education-1"]);
    expect(store.experienceCreates).toBe(0);
    expect(store.educationCreates).toBe(0);
    expect(store.skillWrites).toBe(0);
  });

  test("ambiguous skill aliases leave existing associations untouched", async () => {
    const store = memoryPersistence(profile("profile-1"));
    const response = await handlerFor(store.persistence)(request({ profileUrl, skills: [{ name: "JS" }] }));
    const body: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ unresolvedSkills: [{ name: "JS", status: "AMBIGUOUS", candidates: [{ id: "js-a", name: "JavaScript A" }, { id: "js-b", name: "JavaScript B" }] }] });
    expect(store.saved?.skills).toHaveLength(1);
    expect(store.skillWrites).toBe(0);
  });

  test("transaction failure rolls back profile and related child writes", async () => {
    const original = profile("profile-1");
    const store = memoryPersistence(original);
    store.failNextEducationCreate();
    const response = await handlerFor(store.persistence)(request({
      profileUrl,
      name: "Should roll back",
      education: [{ institution: "Example University" }],
    }));

    expect(response.status).toBe(500);
    expect(store.saved).toEqual(original);
    expect(store.educationCreates).toBe(1);
  });

  test("serialization conflicts retry and eventually persist the import", async () => {
    const store = memoryPersistence(profile("profile-1"));
    store.simulateSerializationConflict();
    const response = await handlerFor(store.persistence)(request({ profileUrl, headline: "After retry" }));

    expect(response.status).toBe(200);
    expect(store.transactionCount).toBe(2);
    expect(store.saved?.headline).toBe("After retry");
  });

  test("imports are scoped to the authenticated student, ignoring submitted ownership fields", async () => {
    const store = memoryPersistence(profile("profile-1"));
    const response = await handlerFor(store.persistence)(request({
      profileUrl,
      name: "Only student one",
      studentProfileId: "student-2",
    }));

    expect(response.status).toBe(200);
    expect(store.saved?.name).toBe("Only student one");
    expect(store.transactionCount).toBe(1);
  });
});
