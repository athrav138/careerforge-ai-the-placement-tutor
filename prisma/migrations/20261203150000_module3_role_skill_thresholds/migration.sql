-- Store exact minimum scores so requirements can express values such as 75%.
-- Legacy category-only requirements use the lower bound of their documented band.
ALTER TABLE "RoleSkill" ADD COLUMN "requiredScore" DOUBLE PRECISION;

UPDATE "RoleSkill"
SET "requiredScore" = CASE upper("requiredProficiency")
    WHEN 'BEGINNER' THEN 0
    WHEN 'BASIC' THEN 40
    WHEN 'INTERMEDIATE' THEN 60
    WHEN 'ADVANCED' THEN 80
    ELSE NULL
END
WHERE "requiredScore" IS NULL;

ALTER TABLE "RoleSkill"
    ADD CONSTRAINT "RoleSkill_requiredScore_range_check"
    CHECK ("requiredScore" IS NULL OR ("requiredScore" >= 0 AND "requiredScore" <= 100));
