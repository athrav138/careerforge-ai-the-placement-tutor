# Phase 5C — Importer Compatibility Design

**Verdict:** Current importer is source-validated but production-incompatible. No importer execution or database connection occurred in this phase.

## Current implementation reviewed

File: `scripts/import-career-intelligence.mjs`.

- Loads skills, roles, skill relations, projects, project guides, learning resources and source JSON. It validates canonical keys/references and project guide coverage/content. Guide content is validated but not persisted.
- The `--dry-run` path prints a content hash and planned entity upsert counts and exits before PrismaClient construction (per current code/docs). This proves source consistency only, not target schema compatibility.
- Write mode uses one Prisma interactive transaction with 300,000 ms timeout and 15,000 ms maxWait; it sequentially upserts source rows, skills, roles, RoleSkill/SkillRelation, projects/ProjectRole and LearningResource, then writes DatasetImport provenance. Approximate operation count is about two thousand; row-by-row remote duration has not been benchmarked.
- Upserts use unique canonical keys/names/composite relation keys. Existing legacy Project rows without canonicalKey are not discovered as canonical matches by the current orphan scan, which only checks rows with non-null canonicalKey. The importer may therefore create canonical projects alongside legacy ones; the old recommendation FKs remain on the legacy IDs. This is safe from direct deletion but risks duplicate user-facing concepts and split history.
- Canonical role upserts similarly cannot map a pre-existing role with NULL canonicalKey merely from its title. Skill upsert by name can target existing rows, but Phase 5B did not capture live names/category/alias identity; case/normalization conflicts need preflight.
- The importer reports absent source keys as REMOVED_CANDIDATE and does not silently delete those rows. Stale ProjectRole links are not reconciled; source-data identity aliases and multiple ID cases need explicit handling.
- Technology projection uses an explicit technologies array when supplied or a curated technology-skill allowlist; it no longer treats every skill as technology. Review the allowlist and empty cases with source content before writing.
- Current full-write transaction is atomic at DB transaction level if it completes/rolls back, but ~2k sequential upserts at five-minute timeout is unmeasured against production. It can hold locks/resources and has no durable per-chunk resume log; DatasetImport is written in the transaction so it cannot record a rolled-back failure.

File: `prisma/seed.mjs`.

- It has 10 legacy fixture projects keyed by hand-maintained `project-*` IDs, no canonicalKey and legacy MEDIUM/HARD difficulty values. `--include-legacy-projects` is required for this subset in the current branch.
- Do not use seed as a catalog migration. The careers-only seed has separate name-based matching and writes legacy relation arrays; the normal seed uses broad upserts for roles/questions and can overwrite role mappings. The root Prisma client is created at module scope, so the seed dry-run should not be treated as an offline migration preflight unless verified on the exact version.

## Required importer redesign

### 1. Strict target-schema preflight

Before opening a write transaction, check database/branch identity through the approved secure path and query table/column/constraint/index signatures for every importer target. Validate unique conflict targets, FK destinations, required array/default/nullability assumptions, and absence of incompatible partial indexes. Fail closed with a concise report. Never fall back to production automatically or create a client in source-only dry-run mode.

### 2. Stable mapping manifest

Create a reviewed, versioned mapping file separate from catalog source:

- canonical project key → existing Project.id or CREATE;
- canonical role key → existing CareerRole.id or CREATE;
- canonical skill key → existing Skill.id or CREATE;
- explicit aliases and disposition for production-only roles/skills/projects;
- mapping author/review timestamp and source evidence.

Reject missing, duplicate, cyclic, one-to-many or conflicting mappings unless a model explicitly supports them. Do not derive identity from title alone. Keep the 10 current project IDs and all 25 ProjectRecommendation foreign keys unchanged.

### 3. Immutable diff and safe write contract

Generate a deterministic plan from source hashes + target read-only snapshot. Classify each row as exact unchanged, metadata update, new canonical item, mapped legacy item, legacy-only, or ambiguity. A diff should include stable IDs/keys and scalar changes, not user/student content. Require explicit no-delete semantics in code. Do not import recommendation progress or user declarations from catalog data.

For a mapped existing project, update its canonicalKey and approved catalog metadata in place while preserving id, legacy careerRoleId and all recommendations. For new canonical projects, insert by unique canonicalKey. Never create the same key twice. Preserve old CareerRole/Skill IDs by mapping canonical keys onto them before upserts. Keep legacy-only rows and their joins.

### 4. Relationship transition

After explicit mappings and schema exist, populate ProjectRole from legacy careerRoleId as one primary link. Copy role requirements into RoleSkill from both existing representations only after comparing the row sets. Backfill canonical project and skill relations by mapped IDs. Verify exact counts, pair equality, duplicate behavior and all FKs before considering any legacy relation retirement. Do not remove legacy fields/joins in the import.

### 5. Transaction and resume strategy

Benchmark a read-only target diff and a write-scale test on a separately approved isolated environment before selecting transaction design. The current one-transaction approach offers all-or-nothing writes but has no production performance evidence. Preferred plan:

1. Validate and stage desired rows into a run-scoped staging area or generated SQL/data artifact.
2. Apply bounded, idempotent entity batches in dependency order with a durable batch ID/content hash and status journal.
3. Keep foreign-key dependent relationship batches after parent rows; verify counts and exact key sets after each phase.
4. Make each batch restartable and detect input-hash drift. Do not advertise whole-import atomicity if chunked.
5. On failure, stop dependent batches, retain journal and immutable diff, then resume or restore using a tested procedure. Never “rollback” by deleting projects because cascades can destroy user-linked records.

If measured production volume safely fits one transaction, retain one transaction but prove runtime, lock impact, timeout, and rollback on representative isolated data first. Do not increase transaction timeout as a substitute for measurement.

### 6. Provenance and deprecation

`DatasetImport` should record immutable input hash, schema/importer version, mapping-manifest hash, entity counts, run ID, outcome and timestamps. Separate attempted runs from committed batches so failures are observable. Record source attribution and license. Missing source rows become review candidates; deprecation is an explicit reversible field/workflow and never a cascade delete.

## Go/no-go requirements

The importer remains NOT READY until: migration history resolved; target schema preflight passes; mapping manifest approved; duplicate/missing skill and role conflicts resolved; all 10 legacy Project and 25 recommendation references accounted for; no-delete behavior covered by tests; dry-run output reviewed; transaction strategy validated; backup/recovery gate passes; and a separate owner authorization permits a specific import run.

No code in the importer or seed was changed by this Phase 5C document task.
