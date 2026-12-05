-- Archive removed-module records transactionally. This migration must stop on
-- schema drift or any same-ID/different-payload archive row before source drops.
BEGIN;

CREATE TABLE IF NOT EXISTS "_RemovedModule_JobOpportunityArchive" (LIKE "JobOpportunity" INCLUDING ALL);
CREATE TABLE IF NOT EXISTS "_RemovedModule_JobRecommendationArchive" (LIKE "JobRecommendation" INCLUDING ALL);
CREATE TABLE IF NOT EXISTS "_RemovedModule_JobApplicationArchive" (LIKE "JobApplication" INCLUDING ALL);
CREATE TABLE IF NOT EXISTS "_RemovedModule_NotificationArchive" (LIKE "Notification" INCLUDING ALL);

-- Exclude concurrent changes while payloads are compared, copied, and verified.
LOCK TABLE "JobOpportunity", "JobRecommendation", "JobApplication", "Notification",
  "_RemovedModule_JobOpportunityArchive", "_RemovedModule_JobRecommendationArchive",
  "_RemovedModule_JobApplicationArchive", "_RemovedModule_NotificationArchive"
  IN ACCESS EXCLUSIVE MODE;

-- Validate column shape and full row payload equality before inserting anything.
DO $$
DECLARE
  pair RECORD;
  source_shape JSONB;
  archive_shape JSONB;
  has_conflicts BOOLEAN;
BEGIN
  FOR pair IN
    SELECT * FROM (VALUES
      ('JobOpportunity', '_RemovedModule_JobOpportunityArchive'),
      ('JobRecommendation', '_RemovedModule_JobRecommendationArchive'),
      ('JobApplication', '_RemovedModule_JobApplicationArchive'),
      ('Notification', '_RemovedModule_NotificationArchive')
    ) AS names(source_name, archive_name)
  LOOP
    EXECUTE format(
      'SELECT jsonb_agg(jsonb_build_array(column_name, ordinal_position, data_type, udt_name, is_nullable) ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = %L AND table_name = %L',
      'public', pair.source_name
    ) INTO source_shape;
    EXECUTE format(
      'SELECT jsonb_agg(jsonb_build_array(column_name, ordinal_position, data_type, udt_name, is_nullable) ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema = %L AND table_name = %L',
      'public', pair.archive_name
    ) INTO archive_shape;

    IF source_shape IS NULL OR archive_shape IS DISTINCT FROM source_shape THEN
      RAISE EXCEPTION 'Archive schema for % does not exactly match source table %', pair.archive_name, pair.source_name;
    END IF;

    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM %I AS s JOIN %I AS a USING ("id") WHERE to_jsonb(s) IS DISTINCT FROM to_jsonb(a))',
      pair.source_name, pair.archive_name
    ) INTO has_conflicts;
    IF has_conflicts THEN
      RAISE EXCEPTION 'Archive payload conflict for source table % and archive table %', pair.source_name, pair.archive_name;
    END IF;
  END LOOP;
END $$;

INSERT INTO "_RemovedModule_JobOpportunityArchive"
SELECT * FROM "JobOpportunity"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "_RemovedModule_JobRecommendationArchive"
SELECT * FROM "JobRecommendation"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "_RemovedModule_JobApplicationArchive"
SELECT * FROM "JobApplication"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "_RemovedModule_NotificationArchive"
SELECT * FROM "Notification"
ON CONFLICT ("id") DO NOTHING;

-- Reconcile all source rows after the copy; a mismatch aborts before any drop.
DO $$
DECLARE
  pair RECORD;
  has_mismatch BOOLEAN;
BEGIN
  FOR pair IN
    SELECT * FROM (VALUES
      ('JobOpportunity', '_RemovedModule_JobOpportunityArchive'),
      ('JobRecommendation', '_RemovedModule_JobRecommendationArchive'),
      ('JobApplication', '_RemovedModule_JobApplicationArchive'),
      ('Notification', '_RemovedModule_NotificationArchive')
    ) AS names(source_name, archive_name)
  LOOP
    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM %I AS s LEFT JOIN %I AS a USING ("id") WHERE a."id" IS NULL OR to_jsonb(s) IS DISTINCT FROM to_jsonb(a))',
      pair.source_name, pair.archive_name
    ) INTO has_mismatch;
    IF has_mismatch THEN
      RAISE EXCEPTION 'Archive reconciliation failed for source table % and archive table %', pair.source_name, pair.archive_name;
    END IF;
  END LOOP;
END $$;

DROP TABLE "JobApplication";
DROP TABLE "JobRecommendation";
DROP TABLE "JobOpportunity";
DROP TABLE "Notification";

COMMIT;
