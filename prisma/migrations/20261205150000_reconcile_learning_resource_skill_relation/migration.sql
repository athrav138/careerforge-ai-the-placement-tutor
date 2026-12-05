BEGIN;

-- Prisma's implicit relation table for LearningResource.skills is
-- _LearningResourceToSkill. The previous migration created
-- _LearningResourceSkills instead. Preserve every pair before removing it.
DO $$
DECLARE
  v_table_name TEXT;
BEGIN
  IF to_regclass('public."_LearningResourceSkills"') IS NULL
     AND to_regclass('public."_LearningResourceToSkill"') IS NULL THEN
    RAISE EXCEPTION 'Neither LearningResource-Skill relation table exists';
  END IF;

  FOREACH v_table_name IN ARRAY ARRAY['_LearningResourceSkills', '_LearningResourceToSkill'] LOOP
    IF to_regclass(format('public.%I', v_table_name)) IS NOT NULL THEN
      IF (SELECT count(*) FROM information_schema.columns
          WHERE table_schema = 'public' AND information_schema.columns.table_name = v_table_name) <> 2
         OR EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'public' AND information_schema.columns.table_name = v_table_name
             AND column_name NOT IN ('A', 'B')
         )
         OR EXISTS (
           SELECT 1 FROM information_schema.columns
           WHERE table_schema = 'public' AND information_schema.columns.table_name = v_table_name
             AND column_name IN ('A', 'B')
             AND (data_type <> 'text' OR is_nullable <> 'NO')
         ) THEN
        RAISE EXCEPTION '% must have exactly A/B TEXT NOT NULL columns', v_table_name;
      END IF;
    END IF;
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS "_LearningResourceToSkill" (
  "A" TEXT NOT NULL,
  "B" TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "_LearningResourceToSkill_AB_unique"
  ON "_LearningResourceToSkill"("A", "B");
CREATE INDEX IF NOT EXISTS "_LearningResourceToSkill_B_index"
  ON "_LearningResourceToSkill"("B");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_index i
    JOIN pg_class idx ON idx.oid = i.indexrelid
    JOIN pg_am am ON am.oid = idx.relam
    WHERE idx.oid = to_regclass('public."_LearningResourceToSkill_AB_unique"')
      AND i.indrelid = to_regclass('public."_LearningResourceToSkill"')
      AND i.indisunique AND i.indisvalid AND i.indnatts = 2 AND i.indnkeyatts = 2
      AND am.amname = 'btree'
      AND pg_get_expr(i.indpred, i.indrelid) IS NULL
      AND pg_get_expr(i.indexprs, i.indrelid) IS NULL
      AND (SELECT array_agg(a.attname::text ORDER BY key.ordinality)
           FROM unnest(i.indkey::smallint[]) WITH ORDINALITY AS key(attnum, ordinality)
           JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = key.attnum)
          = ARRAY['A', 'B']::TEXT[]
  ) THEN
    RAISE EXCEPTION '_LearningResourceToSkill_AB_unique has an incompatible definition';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_index i
    JOIN pg_class idx ON idx.oid = i.indexrelid
    JOIN pg_am am ON am.oid = idx.relam
    WHERE idx.oid = to_regclass('public."_LearningResourceToSkill_B_index"')
      AND i.indrelid = to_regclass('public."_LearningResourceToSkill"')
      AND NOT i.indisunique AND i.indisvalid AND i.indnatts = 1 AND i.indnkeyatts = 1
      AND am.amname = 'btree'
      AND pg_get_expr(i.indpred, i.indrelid) IS NULL
      AND pg_get_expr(i.indexprs, i.indrelid) IS NULL
      AND (SELECT array_agg(a.attname::text ORDER BY key.ordinality)
           FROM unnest(i.indkey::smallint[]) WITH ORDINALITY AS key(attnum, ordinality)
           JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = key.attnum)
          = ARRAY['B']::TEXT[]
  ) THEN
    RAISE EXCEPTION '_LearningResourceToSkill_B_index has an incompatible definition';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '_LearningResourceToSkill_A_fkey'
                 AND conrelid = to_regclass('public."_LearningResourceToSkill"')) THEN
    ALTER TABLE "_LearningResourceToSkill"
      ADD CONSTRAINT "_LearningResourceToSkill_A_fkey"
      FOREIGN KEY ("A") REFERENCES "LearningResource"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '_LearningResourceToSkill_B_fkey'
                 AND conrelid = to_regclass('public."_LearningResourceToSkill"')) THEN
    ALTER TABLE "_LearningResourceToSkill"
      ADD CONSTRAINT "_LearningResourceToSkill_B_fkey"
      FOREIGN KEY ("B") REFERENCES "Skill"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class target ON target.oid = c.confrelid
    WHERE c.conname = '_LearningResourceToSkill_A_fkey'
      AND c.conrelid = to_regclass('public."_LearningResourceToSkill"')
      AND c.contype = 'f' AND c.convalidated
      AND target.relname = 'LearningResource' AND target.relnamespace = 'public'::regnamespace
      AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = c.conrelid AND attname = 'A')]::smallint[]
      AND c.confkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = c.confrelid AND attname = 'id')]::smallint[]
      AND c.confdeltype = 'c' AND c.confupdtype = 'c'
  ) THEN
    RAISE EXCEPTION '_LearningResourceToSkill_A_fkey is incompatible';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class target ON target.oid = c.confrelid
    WHERE c.conname = '_LearningResourceToSkill_B_fkey'
      AND c.conrelid = to_regclass('public."_LearningResourceToSkill"')
      AND c.contype = 'f' AND c.convalidated
      AND target.relname = 'Skill' AND target.relnamespace = 'public'::regnamespace
      AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = c.conrelid AND attname = 'B')]::smallint[]
      AND c.confkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = c.confrelid AND attname = 'id')]::smallint[]
      AND c.confdeltype = 'c' AND c.confupdtype = 'c'
  ) THEN
    RAISE EXCEPTION '_LearningResourceToSkill_B_fkey is incompatible';
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public."_LearningResourceSkills"') IS NOT NULL THEN
    INSERT INTO "_LearningResourceToSkill" ("A", "B")
    SELECT "A", "B" FROM "_LearningResourceSkills"
    ON CONFLICT ("A", "B") DO NOTHING;

    IF EXISTS (
      SELECT 1 FROM "_LearningResourceSkills" old_pair
      LEFT JOIN "_LearningResourceToSkill" new_pair
        ON new_pair."A" = old_pair."A" AND new_pair."B" = old_pair."B"
      WHERE new_pair."A" IS NULL
    ) THEN
      RAISE EXCEPTION 'LearningResource-Skill relation reconciliation failed';
    END IF;

    IF (SELECT count(DISTINCT ("A", "B")) FROM "_LearningResourceSkills") <>
       (SELECT count(*) FROM "_LearningResourceSkills" old_pair
        JOIN "_LearningResourceToSkill" new_pair USING ("A", "B")) THEN
      RAISE EXCEPTION 'LearningResource-Skill relation count reconciliation failed';
    END IF;

    DROP TABLE "_LearningResourceSkills";
  END IF;
END $$;

COMMIT;
