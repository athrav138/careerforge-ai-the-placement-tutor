-- Module 3: make legacy role requirements explicit and associate gap snapshots
-- with the career analysis that produced them. No student evidence is deleted.

-- Backfill both existing representations of role requirements into RoleSkill.
-- Defaults are deliberately marked as unverified: they preserve legacy
-- requirements without claiming industry validation.
ALTER TABLE "SkillGap" ADD COLUMN "careerAnalysisId" TEXT;

INSERT INTO "RoleSkill" (
    "id", "careerRoleId", "skillId", "importance", "requiredProficiency",
    "mandatory", "source", "confidence", "createdAt", "updatedAt"
)
SELECT
    'legacy-role-skill-' || mapping."careerRoleId" || '-' || mapping."skillId",
    mapping."careerRoleId",
    mapping."skillId",
    'IMPORTANT',
    'BASIC',
    false,
    'LEGACY_ROLE_MAPPING_UNVERIFIED',
    0,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT cr."id" AS "careerRoleId", required_skill."skillId"
    FROM "CareerRole" cr
    CROSS JOIN LATERAL unnest(cr."requiredSkills") AS required_skill("skillId")
    INNER JOIN "Skill" s ON s."id" = required_skill."skillId"

    UNION

    SELECT DISTINCT role_skill."A" AS "careerRoleId", role_skill."B" AS "skillId"
    FROM "_CareerRoleRequiredSkills" role_skill
) AS mapping
ON CONFLICT ("careerRoleId", "skillId") DO NOTHING;

-- Attribute each old gap to the newest analysis for the same student and role
-- where possible. Rows without such an analysis remain intact as legacy gaps.
WITH latest_analysis AS (
    SELECT DISTINCT ON ("studentProfileId", "careerRoleId")
        "id", "studentProfileId", "careerRoleId"
    FROM "CareerAnalysis"
    ORDER BY "studentProfileId", "careerRoleId", "createdAt" DESC, "id" DESC
)
UPDATE "SkillGap" gap
SET "careerAnalysisId" = analysis."id"
FROM latest_analysis analysis
WHERE gap."studentProfileId" = analysis."studentProfileId"
  AND gap."careerRoleId" = analysis."careerRoleId"
  AND gap."careerAnalysisId" IS NULL;

DROP INDEX "SkillGap_studentProfileId_careerRoleId_skillId_key";

CREATE UNIQUE INDEX "SkillGap_careerAnalysisId_skillId_key"
    ON "SkillGap"("careerAnalysisId", "skillId");

ALTER TABLE "SkillGap"
    ADD CONSTRAINT "SkillGap_careerAnalysisId_fkey"
    FOREIGN KEY ("careerAnalysisId") REFERENCES "CareerAnalysis"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
