-- Phase 5E.9 owner-run evidence export. Read-only SELECT statements only.
-- Do not run through Codex. In Neon Console, verify project/production branch first.
-- The last recorded production inspection was 2026-12-10 and found legacy schema.
-- Run statement 1 first. Run optional statements only when their required columns
-- are reported available. Every row-level query is restricted to these exact IDs.

-- 1. Schema capability check. Reads public catalog metadata only; no user rows.
SELECT requested.table_name,
       requested.column_name,
       EXISTS (
         SELECT 1
         FROM information_schema.columns AS c
         WHERE c.table_schema = 'public'
           AND c.table_name = requested.table_name
           AND c.column_name = requested.column_name
       ) AS column_available
FROM (VALUES
  ('CareerRole', 'id'),
  ('CareerRole', 'title'),
  ('CareerRole', 'domain'),
  ('CareerRole', 'description'),
  ('CareerRole', 'requiredSkills'),
  ('CareerRole', 'createdAt'),
  ('CareerRole', 'updatedAt'),
  ('CareerRole', 'canonicalKey'),
  ('CareerRole', 'family'),
  ('CareerRole', 'alternativeTitles'),
  ('CareerRole', 'responsibilities'),
  ('CareerRole', 'entryLevelSuitability'),
  ('CareerRole', 'experienceLevel'),
  ('CareerRole', 'source'),
  ('CareerRole', 'sourceRef'),
  ('CareerRole', 'verifiedAt'),
  ('Skill', 'id'),
  ('Skill', 'name'),
  ('Skill', 'category'),
  ('Skill', 'description'),
  ('Skill', 'createdAt'),
  ('Skill', 'updatedAt'),
  ('_CareerRoleRequiredSkills', 'A'),
  ('_CareerRoleRequiredSkills', 'B'),
  ('RoleSkill', 'careerRoleId'),
  ('RoleSkill', 'skillId'),
  ('RoleSkill', 'importance'),
  ('RoleSkill', 'requiredProficiency'),
  ('RoleSkill', 'requiredScore'),
  ('RoleSkill', 'mandatory'),
  ('RoleSkill', 'reason'),
  ('RoleSkill', 'source'),
  ('RoleSkill', 'confidence'),
  ('RoleSkill', 'verifiedAt'),
  ('RoleSkill', 'createdAt'),
  ('RoleSkill', 'updatedAt'),
  ('StudentProfile', 'targetCareerId'),
  ('CareerAnalysis', 'careerRoleId'),
  ('CareerRecommendation', 'careerRoleId'),
  ('SkillGap', 'careerRoleId'),
  ('LearningRoadmap', 'careerRoleId'),
  ('Resume', 'targetCareerId'),
  ('InterviewQuestion', 'careerRoleId'),
  ('Project', 'careerRoleId'),
  ('ProjectRole', 'careerRoleId'),
  ('ProjectRecommendation', 'projectId')
) AS requested(table_name, column_name)
ORDER BY requested.table_name, requested.column_name;

-- Exact production CareerRole rows, timestamps, required skill ID array and
-- metadata. to_jsonb(key) safely returns NULL when an optional column is absent;
-- the booleans distinguish absent fields from fields present with NULL values.
SELECT cr."id" AS "careerRoleId",
       cr."title" AS "roleName",
       cr."description" AS "originalDescription",
       cr."domain" AS "originalDomain",
       cr."requiredSkills" AS "requiredSkillIdsArray",
       cr."createdAt",
       cr."updatedAt",
       to_jsonb(cr)->>'canonicalKey' AS "canonicalKeyIfPresent",
       to_jsonb(cr)->>'family' AS "familyIfPresent",
       to_jsonb(cr)->'alternativeTitles' AS "alternativeTitlesIfPresent",
       to_jsonb(cr)->'responsibilities' AS "responsibilitiesIfPresent",
       to_jsonb(cr)->>'entryLevelSuitability' AS "entryLevelSuitabilityIfPresent",
       to_jsonb(cr)->>'experienceLevel' AS "experienceLevelIfPresent",
       to_jsonb(cr)->>'source' AS "sourceIfPresent",
       to_jsonb(cr)->>'sourceRef' AS "sourceRefIfPresent",
       to_jsonb(cr)->>'verifiedAt' AS "verifiedAtIfPresent",
       to_jsonb(cr) ? 'canonicalKey' AS "canonicalKeyFieldPresent",
       to_jsonb(cr) ? 'source' AS "sourceFieldPresent",
       to_jsonb(cr) ? 'sourceRef' AS "sourceRefFieldPresent",
       to_jsonb(cr) ? 'verifiedAt' AS "verifiedAtFieldPresent"
FROM public."CareerRole" AS cr
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
ORDER BY cr."id";

-- Original linked Skill rows through the last-verified legacy implicit join.
-- Skill descriptions and join attributes are read dynamically if present.
-- The last production inspection found Skill.description and relation
-- attributes/timestamps absent; NULLs plus field-presence flags make that clear.
SELECT cr."id" AS "careerRoleId",
       cr."title" AS "roleName",
       link."B" AS "skillId",
       s."name" AS "skillName",
       s."category" AS "skillCategory",
       to_jsonb(s)->>'description' AS "skillDescriptionIfPresent",
       to_jsonb(s)->'aliases' AS "skillAliasesIfPresent",
       to_jsonb(s)->>'parentSkillId' AS "parentSkillIdIfPresent",
       to_jsonb(s) ? 'description' AS "skillDescriptionFieldPresent",
       to_jsonb(link)->>'importance' AS "importanceIfPresent",
       to_jsonb(link)->>'requiredProficiency' AS "requiredProficiencyIfPresent",
       to_jsonb(link)->>'requiredScore' AS "requiredScoreIfPresent",
       to_jsonb(link)->>'mandatory' AS "mandatoryIfPresent",
       to_jsonb(link)->>'reason' AS "relationshipReasonIfPresent",
       to_jsonb(link)->>'source' AS "relationshipSourceIfPresent",
       to_jsonb(link)->>'confidence' AS "relationshipConfidenceIfPresent",
       to_jsonb(link)->>'verifiedAt' AS "relationshipVerifiedAtIfPresent",
       to_jsonb(link)->>'createdAt' AS "relationshipCreatedAtIfPresent",
       to_jsonb(link)->>'updatedAt' AS "relationshipUpdatedAtIfPresent"
FROM public."CareerRole" AS cr
JOIN public."_CareerRoleRequiredSkills" AS link ON link."A" = cr."id"
JOIN public."Skill" AS s ON s."id" = link."B"
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
ORDER BY cr."id", s."id";

-- Counts only; no profile IDs or personal data are returned. These tables and
-- columns were verified in the last production inspection. Reconfirm statement
-- 1 on the target branch before running.
SELECT cr."id" AS "careerRoleId",
       cr."title" AS "roleName",
       (SELECT COUNT(*) FROM public."StudentProfile" AS sp WHERE sp."targetCareerId" = cr."id") AS "studentProfileTargetCount",
       (SELECT COUNT(*) FROM public."CareerAnalysis" AS ca WHERE ca."careerRoleId" = cr."id") AS "careerAnalysisCount",
       (SELECT COUNT(*) FROM public."SkillGap" AS sg WHERE sg."careerRoleId" = cr."id") AS "skillGapCount",
       (SELECT COUNT(*) FROM public."Project" AS p WHERE p."careerRoleId" = cr."id") AS "legacyProjectPrimaryRoleCount",
       (SELECT COUNT(*)
          FROM public."ProjectRecommendation" AS pr
          JOIN public."Project" AS p ON p."id" = pr."projectId"
         WHERE p."careerRoleId" = cr."id") AS "projectRecommendationViaLegacyProjectCount"
FROM public."CareerRole" AS cr
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
ORDER BY cr."id";

-- OPTIONAL count query: run only if statement 1 confirms Resume.targetCareerId.
-- Returns counts only; it never reads resume text or file metadata.
SELECT cr."id" AS "careerRoleId",
       COUNT(resume."id") AS "resumeTargetCount"
FROM public."CareerRole" AS cr
LEFT JOIN public."Resume" AS resume ON resume."targetCareerId" = cr."id"
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
GROUP BY cr."id"
ORDER BY cr."id";

-- OPTIONAL count query: run only if statement 1 confirms LearningRoadmap.careerRoleId.
SELECT cr."id" AS "careerRoleId",
       COUNT(roadmap."id") AS "learningRoadmapCount"
FROM public."CareerRole" AS cr
LEFT JOIN public."LearningRoadmap" AS roadmap ON roadmap."careerRoleId" = cr."id"
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
GROUP BY cr."id"
ORDER BY cr."id";

-- OPTIONAL count query: run only if statement 1 confirms InterviewQuestion.careerRoleId.
SELECT cr."id" AS "careerRoleId",
       COUNT(iq."id") AS "interviewQuestionCount"
FROM public."CareerRole" AS cr
LEFT JOIN public."InterviewQuestion" AS iq ON iq."careerRoleId" = cr."id"
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
GROUP BY cr."id"
ORDER BY cr."id";

-- OPTIONAL count query: run only if statement 1 confirms CareerRecommendation.careerRoleId.
-- Counts only; no student or explanation fields are selected.
SELECT cr."id" AS "careerRoleId",
       COUNT(rec."id") AS "careerRecommendationCount"
FROM public."CareerRole" AS cr
LEFT JOIN public."CareerRecommendation" AS rec ON rec."careerRoleId" = cr."id"
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
GROUP BY cr."id"
ORDER BY cr."id";

-- OPTIONAL relationship export: run only if statement 1 confirms RoleSkill.careerRoleId
-- and RoleSkill.skillId. Includes only the six roles and their linked skills.
SELECT rs."careerRoleId",
       rs."skillId",
       to_jsonb(rs)->>'importance' AS "importanceIfPresent",
       to_jsonb(rs)->>'requiredProficiency' AS "requiredProficiencyIfPresent",
       to_jsonb(rs)->>'requiredScore' AS "requiredScoreIfPresent",
       to_jsonb(rs)->>'mandatory' AS "mandatoryIfPresent",
       to_jsonb(rs)->>'reason' AS "reasonIfPresent",
       to_jsonb(rs)->>'source' AS "sourceIfPresent",
       to_jsonb(rs)->>'confidence' AS "confidenceIfPresent",
       to_jsonb(rs)->>'verifiedAt' AS "verifiedAtIfPresent",
       to_jsonb(rs)->>'createdAt' AS "createdAtIfPresent",
       to_jsonb(rs)->>'updatedAt' AS "updatedAtIfPresent"
FROM public."RoleSkill" AS rs
WHERE rs."careerRoleId" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
ORDER BY rs."careerRoleId", rs."skillId";

-- OPTIONAL count query: run only if statement 1 confirms ProjectRole.careerRoleId.
SELECT cr."id" AS "careerRoleId",
       COUNT(project_role."projectId") AS "projectRoleLinkCount"
FROM public."CareerRole" AS cr
LEFT JOIN public."ProjectRole" AS project_role ON project_role."careerRoleId" = cr."id"
WHERE cr."id" IN (
  'seed-network-administrator',
  'seed-network-engineer',
  'seed-qa-engineer',
  'seed-software-test-engineer',
  'seed-system-architect',
  'seed-technical-writer'
)
GROUP BY cr."id"
ORDER BY cr."id";
