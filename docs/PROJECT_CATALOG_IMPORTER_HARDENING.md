# Project Catalog Importer Hardening (Phase 5A)

**Scope:** `scripts/import-career-intelligence.mjs` write path and `prisma/seed.mjs`. All changes verified offline; **no database write path was executed**. The importer remains unapproved for production use until target schema, credentials, and backup are independently verified.

## 1. What changed

### Preflight validation (before `PrismaClient` construction)

New fatal checks added to the existing validation block:

- **Exactly one primary role per project** — projects with role links must have `primaryCount === 1`; zero or multiple is an error.
- **Duplicate role links** — the same role key twice within one project is an error.
- **Guide/project primary agreement** — `guide.primaryRoleId` must equal the project's `isPrimary` role key.
- **Optional `technologies` field** — if present on a project record it must be an array of non-empty strings.
- Technology allowlist keys are checked against the skill catalog; unknown keys produce a warning.

All existing checks retained: unique keys, role/skill referential integrity, guide coverage 1:1, overview word count, objectives/phases/rubric/interview-question structure, prerequisite cycle detection.

### Technology mapping (semantic fix)

Previously `Project.technologies` was populated with **skill names** — semantically wrong, since canonical skills include competencies and concepts. Now:

1. Explicit `project.technologies` array wins verbatim (forward-compatible; none exist today).
2. Otherwise, names are derived only from skills whose key is in `TECHNOLOGY_SKILL_KEYS` — a curated allowlist of ~90 concrete languages, frameworks, tools, platforms, databases, protocols and named products.
3. All other skills remain exclusively in `requiredSkills`, `prerequisiteSkillIds`, and the `skillRelations` M-N relation — nothing discarded, nothing fabricated.

Measured result on the current catalog: **170 projects** derive technologies, **9 projects** legitimately get `[]` (non-technology projects: system-design documents, process-testing entries, technical-writing, SOC process work), **0 fabricated**.

### Dry-run output

`--dry-run` still exits before `new PrismaClient()`. It now additionally prints:

- `Catalog content hash (sha256)` over all eight dataset files — stored in `DatasetImport.details.contentHash` on write.
- `Planned upserts (write mode)` per entity type.
- Project technology provenance counts (explicit / derived / empty).

CREATE/UPDATE/UNCHANGED classification requires reading the target and is only possible inside an authorized write run; the dry run intentionally does not pretend to classify.

### Transaction and atomicity

The entire write set — data sources, skills, roles, role-skills, skill relations, projects, project-role links, learning resources, and `DatasetImport` provenance — now runs inside **one interactive transaction** (`prisma.$transaction(async (tx) => …, { timeout: 300000, maxWait: 15000 })`). Any failure rolls back the whole catalog write set.

Honesty note: ~2,000 sequential upserts in one transaction is heavy for a remote database; the 300s timeout is a ceiling, not a guarantee. If the target cannot sustain it, the fallback is per-entity-type transactions — safe because every write is an idempotent upsert and re-running the same `--batch` key converges. Atomicity is claimed **only** for the single-transaction path as implemented; it has not been exercised against a live database.

### Removal / deprecation handling

Before project upserts, the importer reads existing rows with non-null `canonicalKey` and reports any whose key is absent from the source as `REMOVED_CANDIDATE`. **No rows are modified or deleted.** Deprecation vocabulary (`verificationStatus` value) and its effect on `ProjectRecommendation` history are an owner decision; the schema's free-text `verificationStatus` could carry a future `RETIRED` value but none is invented here.

### Provenance

`DatasetImport.details` now records `{ summary, warnings, contentHash, batchKey }` per entity type.

## 2. `prisma/seed.mjs` reconciliation

**Findings:**

- Contains **10** legacy fixture projects (not 12) with hand-maintained `project-*` ids, `canonicalKey` unset, legacy difficulty values (`MEDIUM`/`HARD`), real technology names, and lowercase skill names upserted as new `Skill` rows with category `CAREER` — which can create **duplicate skill rows** alongside canonical skills (case-sensitive `name` uniqueness).
- No exact title overlap with the 179-project catalog, but clear conceptual overlap (churn analysis, ETL pipeline, dashboards, CI/CD, deployment, security audit).
- `new PrismaClient()` at module scope; the main path had **no dry-run at all** and wrote unconditionally. `--dry-run` was only honored inside `--career-roles-only`, and even there after database reads.

**Changes made (local only):**

- `main()` now exits with a written plan on `--dry-run` **before any database access** (verified: prints role/question/project counts and the canonical-catalog pointer, performs no queries).
- The legacy project block is skipped unless `--include-legacy-projects` is passed; the seed summary reports the skip.

**Recommendation:** keep the seed project block as an explicit opt-in dev fixture. Retiring it entirely is an owner decision; converting its entries into canonical records is possible but unnecessary — the canonical catalog already covers these concepts with guides.

## 3. Remaining gaps (documented, not implemented)

- Target-schema verification gate: the write path still assumes the KB schema (`canonicalKey`, `ProjectRole`, enrichment columns) exists. It must not run until a verified isolated target confirms it.
- `Project.careerRoleId` still uses first-primary semantics — now safe because exactly one primary is enforced.
- `prerequisites[]` entries that are not canonical skill keys remain warnings, not errors (catalog currently has none).
- Guide `technologyStack.recommended` in the JSON is itself derived from skill names by the generator; the UI labels it "Suggested stack". If true technology names are wanted there, that is a generator/content decision for a later phase — the DB projection no longer depends on it.
- Single-transaction write path unexercised against any database.
