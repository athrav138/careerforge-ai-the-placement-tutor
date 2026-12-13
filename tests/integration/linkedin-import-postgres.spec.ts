import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import {
  persistLinkedInImport,
  type LinkedInImportPersistence,
} from "../../src/lib/linkedin-import-core";
import { validateLinkedInImportPayload } from "../../src/lib/linkedin-import-contract";
import { createPrismaLinkedInImportPersistence } from "../../src/lib/linkedin-import-prisma-persistence";

const expectedBranchId = "br-square-cell-ax2xqpkz";
const expectedEndpointId = "ep-tiny-hill-axlflc4n";
const targetBranchId = process.env.PHASE2V7_TEST_BRANCH_ID;
const databaseUrl = process.env.DATABASE_URL;
if (targetBranchId !== expectedBranchId || !databaseUrl) {
  throw new Error("PostgreSQL persistence tests require the explicitly approved Phase 2V.7 branch.");
}
const databaseHost = new URL(databaseUrl).hostname;
if (!databaseHost.startsWith(`${expectedEndpointId}.`) && !databaseHost.startsWith(`${expectedEndpointId}-`)) {
  throw new Error("Refusing LinkedIn persistence tests: DATABASE_URL is not the approved Phase 2V.7 branch endpoint.");
}

const prisma = new PrismaClient();
const persistence = createPrismaLinkedInImportPersistence(prisma);
const tag = `phase2v7_${randomUUID().replaceAll("-", "")}`;
const profileUrl = `https://www.linkedin.com/in/${tag}`;
const createdUserIds: string[] = [];
const createdSkillNames: string[] = [];
let canonicalSkillName = "";
let ambiguousAlias = "";

async function createStudent(): Promise<string> {
  const user = await prisma.user.create({
    data: {
      name: tag,
      email: `${tag}_${createdUserIds.length}@example.test`,
      studentProfile: { create: {} },
    },
    select: { id: true, studentProfile: { select: { id: true } } },
  });
  createdUserIds.push(user.id);
  if (!user.studentProfile) throw new Error("Synthetic student profile was not created.");
  return user.studentProfile.id;
}

async function importData(studentProfileId: string, raw: Record<string, unknown>, store = persistence) {
  const validated = validateLinkedInImportPayload(raw);
  if (!validated.ok) throw new Error(`Invalid synthetic import: ${JSON.stringify(validated.issues)}`);
  return persistLinkedInImport(studentProfileId, validated.data, raw, store);
}

test.describe("LinkedIn import against the real Prisma persistence adapter", () => {
  test.setTimeout(60_000);

  test.beforeAll(async () => {
    await prisma.$connect();
    const targetMigration = await prisma.$queryRaw<Array<{ migration_name: string }>>`
      SELECT migration_name FROM "_prisma_migrations"
      WHERE migration_name = '20261213120000_linkedin_import_provenance' AND finished_at IS NOT NULL
    `;
    if (targetMigration.length !== 1) throw new Error("Phase 2V.7 migration must be deployed by Prisma Migrate before these tests run.");

    canonicalSkillName = `${tag} Canonical Skill`;
    ambiguousAlias = `${tag} ambiguous alias`;
    await prisma.skill.create({ data: { name: canonicalSkillName, category: "TEST", aliases: [] } });
    createdSkillNames.push(canonicalSkillName);
    for (const suffix of ["One", "Two"]) {
      const name = `${tag} Ambiguous ${suffix}`;
      await prisma.skill.create({ data: { name, category: "TEST", aliases: [ambiguousAlias] } });
      createdSkillNames.push(name);
    }
  });

  test.afterEach(async () => {
    if (createdUserIds.length) {
      await prisma.user.deleteMany({ where: { id: { in: [...createdUserIds] } } });
      createdUserIds.length = 0;
    }
  });

  test.afterAll(async () => {
    await prisma.skill.deleteMany({ where: { name: { in: createdSkillNames } } });
    await prisma.$disconnect();
  });

  test("persists profile and children, then preserves omitted fields and collections", async () => {
    const studentProfileId = await createStudent();
    await importData(studentProfileId, {
      profileUrl,
      name: "Initial Name",
      headline: "Initial headline",
      about: "Existing summary",
      skills: [{ name: canonicalSkillName, proficiency: "ADVANCED" }],
      experience: [{ company: "Example Co", title: "Engineer", description: "Built a useful system." }],
      education: [{ institution: "Example University", degree: "BSc" }],
    });

    await importData(studentProfileId, { profileUrl, name: "Updated Name" });
    const profile = await prisma.linkedInProfile.findUnique({
      where: { studentProfileId },
      include: { skills: true, experience: true, education: true },
    });

    expect(profile).toMatchObject({
      name: "Updated Name",
      headline: "Initial headline",
      about: "Existing summary",
      importSource: "USER_SUBMITTED",
      importStatus: "IMPORT_SUCCESS",
      apiConnectionStatus: "NOT_CONNECTED",
    });
    expect(profile?.skills).toHaveLength(1);
    expect(profile?.skills[0]).toMatchObject({ sourceType: "USER_SUBMITTED", evidenceType: "SELF_REPORTED", verified: false });
    expect(profile?.experience).toHaveLength(1);
    expect(profile?.education).toHaveLength(1);
  });

  test("rolls back profile and child writes after a mid-transaction failure", async () => {
    const studentProfileId = await createStudent();
    const failingPersistence: LinkedInImportPersistence = {
      transaction: (operation, options) => persistence.transaction(async (tx) => operation({
        ...tx,
        createEducation: async (data) => {
          await tx.createEducation(data);
          throw new Error("synthetic failure after education write");
        },
      }), options),
    };

    await expect(importData(studentProfileId, {
      profileUrl,
      name: "Must roll back",
      skills: [{ name: canonicalSkillName }],
      experience: [{ company: "Example Co", title: "Engineer" }],
      education: [{ institution: "Example University" }],
    }, failingPersistence)).rejects.toThrow("synthetic failure after education write");

    expect(await prisma.linkedInProfile.count({ where: { studentProfileId } })).toBe(0);
    expect(await prisma.linkedInSkill.count({ where: { profile: { studentProfileId } } })).toBe(0);
    expect(await prisma.linkedInExperience.count({ where: { profile: { studentProfileId } } })).toBe(0);
    expect(await prisma.linkedInEducation.count({ where: { profile: { studentProfileId } } })).toBe(0);
  });

  test("serializes concurrent imports for one student and isolates concurrent students", async () => {
    const sharedStudent = await createStudent();
    const studentA = await createStudent();
    const studentB = await createStudent();
    const sameStudentResults = await Promise.all([
      importData(sharedStudent, { profileUrl, name: "Concurrent A", skills: [{ name: canonicalSkillName }] }),
      importData(sharedStudent, { profileUrl, name: "Concurrent B", skills: [{ name: canonicalSkillName }] }),
    ]);
    expect(sameStudentResults).toHaveLength(2);
    expect(await prisma.linkedInProfile.count({ where: { studentProfileId: sharedStudent } })).toBe(1);
    expect(await prisma.linkedInSkill.count({ where: { profile: { studentProfileId: sharedStudent } } })).toBe(1);

    const otherStudentResults = await Promise.all([
      importData(studentA, { profileUrl: `${profileUrl}-a`, name: "Student A" }),
      importData(studentB, { profileUrl: `${profileUrl}-b`, name: "Student B" }),
    ]);
    expect(otherStudentResults).toHaveLength(2);
    expect(await prisma.linkedInProfile.count({ where: { studentProfileId: { in: [studentA, studentB] } } })).toBe(2);
  });

  test("retries a serialization conflict and binds imports to the authenticated owner id", async () => {
    const studentA = await createStudent();
    const studentB = await createStudent();
    let attempts = 0;
    const oneConflictPersistence: LinkedInImportPersistence = {
      transaction: async (operation, options) => {
        attempts += 1;
        if (attempts === 1) throw Object.assign(new Error("synthetic serialization conflict"), { code: "P2034" });
        return persistence.transaction(operation, options);
      },
    };

    await importData(studentA, { profileUrl, name: "Owner A", studentProfileId: studentB }, oneConflictPersistence);

    expect(attempts).toBe(2);
    expect(await prisma.linkedInProfile.findUnique({ where: { studentProfileId: studentA } })).not.toBeNull();
    expect(await prisma.linkedInProfile.findUnique({ where: { studentProfileId: studentB } })).toBeNull();
  });

  test("ambiguous canonical skill aliases do not create or replace associations", async () => {
    const studentProfileId = await createStudent();
    const result = await importData(studentProfileId, {
      profileUrl,
      skills: [{ name: ambiguousAlias }],
    });

    expect(result.unresolvedSkills).toMatchObject([{ name: ambiguousAlias, status: "AMBIGUOUS" }]);
    expect(await prisma.linkedInSkill.count({ where: { profile: { studentProfileId } } })).toBe(0);
  });
});
