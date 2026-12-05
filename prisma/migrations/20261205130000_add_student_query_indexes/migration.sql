-- These indexes may already exist in a partially prepared schema. Create any
-- missing indexes, then validate the complete catalog definition in-transaction.
BEGIN;

CREATE INDEX IF NOT EXISTS "CareerAnalysis_profile_role_created_idx"
  ON "CareerAnalysis"("studentProfileId", "careerRoleId", "createdAt");

CREATE INDEX IF NOT EXISTS "LearningRoadmap_profile_role_status_updated_idx"
  ON "LearningRoadmap"("studentProfileId", "careerRoleId", "status", "updatedAt");

CREATE INDEX IF NOT EXISTS "Resume_profile_targetCareer_created_idx"
  ON "Resume"("studentProfileId", "targetCareerId", "createdAt");

CREATE INDEX IF NOT EXISTS "ProjectRecommendation_profile_status_relevance_idx"
  ON "ProjectRecommendation"("studentProfileId", "status", "relevanceScore");

CREATE INDEX IF NOT EXISTS "AssessmentAttempt_profile_status_completed_idx"
  ON "AssessmentAttempt"("studentProfileId", "status", "completedAt");

DO $$
DECLARE
  item RECORD;
  actual_columns TEXT[];
  is_compatible BOOLEAN;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('CareerAnalysis_profile_role_created_idx', 'CareerAnalysis', ARRAY['studentProfileId', 'careerRoleId', 'createdAt']::TEXT[]),
      ('LearningRoadmap_profile_role_status_updated_idx', 'LearningRoadmap', ARRAY['studentProfileId', 'careerRoleId', 'status', 'updatedAt']::TEXT[]),
      ('Resume_profile_targetCareer_created_idx', 'Resume', ARRAY['studentProfileId', 'targetCareerId', 'createdAt']::TEXT[]),
      ('ProjectRecommendation_profile_status_relevance_idx', 'ProjectRecommendation', ARRAY['studentProfileId', 'status', 'relevanceScore']::TEXT[]),
      ('AssessmentAttempt_profile_status_completed_idx', 'AssessmentAttempt', ARRAY['studentProfileId', 'status', 'completedAt']::TEXT[])
    ) AS expected(index_name, table_name, key_columns)
  LOOP
    SELECT array_agg(attribute.attname::TEXT ORDER BY key.ordinality)
    INTO actual_columns
    FROM pg_index index_catalog
    JOIN pg_class index_relation ON index_relation.oid = index_catalog.indexrelid
    CROSS JOIN LATERAL unnest(index_catalog.indkey::SMALLINT[]) WITH ORDINALITY AS key(attnum, ordinality)
    JOIN pg_attribute attribute ON attribute.attrelid = index_catalog.indrelid AND attribute.attnum = key.attnum
    WHERE index_relation.oid = to_regclass(format('public.%I', item.index_name))
      AND key.ordinality <= index_catalog.indnkeyatts;

    SELECT EXISTS (
      SELECT 1
      FROM pg_index index_catalog
      JOIN pg_class index_relation ON index_relation.oid = index_catalog.indexrelid
      JOIN pg_class table_relation ON table_relation.oid = index_catalog.indrelid
      JOIN pg_am access_method ON access_method.oid = index_relation.relam
      WHERE index_relation.oid = to_regclass(format('public.%I', item.index_name))
        AND index_relation.relnamespace = 'public'::regnamespace
        AND table_relation.oid = to_regclass(format('public.%I', item.table_name))
        AND NOT index_catalog.indisunique
        AND index_catalog.indisvalid
        AND index_catalog.indisready
        AND index_catalog.indnatts = cardinality(item.key_columns)
        AND index_catalog.indnkeyatts = cardinality(item.key_columns)
        AND NOT EXISTS (
          SELECT 1
          FROM unnest(index_catalog.indoption::SMALLINT[]) AS options(option_value)
          WHERE options.option_value <> 0
        )
        AND access_method.amname = 'btree'
        AND pg_get_expr(index_catalog.indpred, index_catalog.indrelid) IS NULL
        AND pg_get_expr(index_catalog.indexprs, index_catalog.indrelid) IS NULL
        AND NOT EXISTS (
          SELECT 1
          FROM unnest(index_catalog.indcollation::OID[]) WITH ORDINALITY AS index_collation(collation_oid, ordinality)
          JOIN unnest(index_catalog.indkey::SMALLINT[]) WITH ORDINALITY AS key(attnum, ordinality)
            ON key.ordinality = index_collation.ordinality
          JOIN pg_attribute attribute ON attribute.attrelid = index_catalog.indrelid AND attribute.attnum = key.attnum
          WHERE key.ordinality <= index_catalog.indnkeyatts
            AND index_collation.collation_oid <> attribute.attcollation
        )
        AND NOT EXISTS (
          SELECT 1
          FROM unnest(index_catalog.indclass::OID[]) AS opclass_keys(opclass_oid)
          JOIN pg_opclass opclass ON opclass.oid = opclass_oid
          WHERE NOT opclass.opcdefault
        )
        AND array(
          SELECT attribute.attname::TEXT
          FROM unnest(index_catalog.indkey::SMALLINT[]) WITH ORDINALITY AS key(attnum, ordinality)
          JOIN pg_attribute attribute ON attribute.attrelid = index_catalog.indrelid AND attribute.attnum = key.attnum
          WHERE key.ordinality <= index_catalog.indnkeyatts
          ORDER BY key.ordinality
        ) = item.key_columns
    ) INTO is_compatible;

    IF NOT is_compatible OR actual_columns IS DISTINCT FROM item.key_columns THEN
      RAISE EXCEPTION 'Index % is missing or has an incompatible definition', item.index_name;
    END IF;
  END LOOP;
END $$;

COMMIT;
