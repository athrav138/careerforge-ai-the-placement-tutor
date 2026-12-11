# Project Module Implementation Report

## Phase 2 implementation

- Added a versioned local guide schema at `prisma/data/projects/project-learning-guides.v1.json` for all 179 current project keys.
- Added a typed contract in `src/lib/project-learning-guide-types.ts`.
- Added `scripts/generate-project-learning-guides.mjs` so the catalog and full reference document can be regenerated from canonical project, role and skill data.
- Extended `scripts/import-career-intelligence.mjs --dry-run` to validate guide coverage, word counts, canonical references, structure, rubric totals and project hour types.
- Added local tests in `tests/local/project-learning-guides.spec.ts`.
- Corrected `robotics-simulation.estimatedHours` from the invalid string `"senior"` to 60.

## Importer and Prisma field mapping

The current Prisma `Project` model/importer stores the existing project fields such as title, description, difficulty, category/domain, technology and required-skill lists, duration, source/verification metadata, and role relations. The structured guide sections (overview, problem statement, objectives, prerequisite tiers, skill rationale/practice location, ordered roadmap, deliverables, rubric, README/resume/interview guidance) are **not represented as persisted Project columns and are not written by the importer**.

The importer dry-run validates the versioned companion JSON but explicitly reports that guide fields remain local. No schema migration was introduced. A future database integration phase must define an explicit storage and import mapping before attempting to persist the guides.

## Existing recommendation and UI behavior

This phase does not alter recommendation scoring or project persistence behavior. The existing recommendation module continues to select projects using the established role/skill and analysis data. The dashboard project module remains a recommendation/list experience; it does not yet render the new multi-section guide detail view. Connecting guide lookup and presentation is a separate UI/API phase that should consume the typed catalog and handle guide versioning.

## Validation and limits

Use the offline importer dry-run, focused guide tests, local suite, TypeScript, ESLint and `git diff --check` for local verification. Do not run the importer without `--dry-run`. Database identity and migration compatibility remain unverified, and no live integration verification is implied by these checks.

The generated guide content is structurally complete but uses a shared instructional framework. Domain-specific expert review remains necessary before describing all 179 guides as bespoke or production-quality curriculum.

## Phase 3 UI integration

- The dashboard project module now lists the 179 local project records, with search, career-role, difficulty, suggested-stack and canonical-skill filters. Results render in responsive cards and load incrementally.
- Stable project `key` values drive exact detail routes. Unknown keys return the standard not-found page. A missing guide shows project description and available role/skill links without inventing a title match.
- Guide bodies load only on a detail request from the versioned local JSON. The dashboard sends only project summaries to its client component. Runtime files are included in the Next.js trace for project listing and detail routes.
- Detail pages render objectives, problem statement, prerequisite tiers, canonical skill rationale, stack guidance, ordered roadmap phases, validation checks, deliverables, 100-point rubric, extension ideas and portfolio/interview preparation. The page includes anchors, a safe return link and related Skill Gap, roadmap and GitHub links.
- Existing personalized recommendations still come from the database recommendation API and retain their current scoring/status behavior. The API adds a best-effort exact `canonicalKey` mapping so saved recommendations link to local guides when the database schema supports that field. Legacy recommendations remain visible without approximate title matching.
- Career analysis links to the selected local role only when the API supplies its canonical key. Skill Gap links pass the exact canonical display name to the catalog filter. Roadmap and GitHub links are general navigation; they do not write progress or claim a project/repository association.
- The implementation remains local-data-only for guide content. No guide fields are inserted into Prisma, and no database migration, seed, or database write is part of this phase.

### Phase 3 verification

`tests/local/project-guide-catalog.spec.ts` validates the 179-key source catalog, missing-guide behavior and rejection of duplicate or noncanonical references. `tests/local/project-catalog-filters.spec.ts` covers combined filters, unknown filters, bounded search and skill-text search. These tests do not initialize Prisma or connect to Neon.

The guide text is generated from existing role, skill and project records using a shared instructional framework. It is structured and reviewable, but its domain-specific accuracy still needs educator and practitioner review. GitHub repository association and per-guide roadmap task creation are not implemented; the UI only provides safe navigation to those existing modules.

## Phase 4 persistence and compatibility assessment

- **Recommendation:** retain project definitions and all guide content in version-controlled JSON. Keep PostgreSQL as the existing recommendation projection and owner-scoped recommendation state. Guide browsing does not require database persistence, and does not create project or roadmap progress.
- **Current catalog audit:** 179 projects, 179 guides, 69 local roles, 496 local skills, 399 project-role links, and 850 project-skill references. Keys and guide joins are unique; all project and guide role/skill/prerequisite references resolve. All guides have seven phases and 100-point rubrics.
- **Unresolved source-data item:** `e-commerce-api` has two role links marked primary (`backend-developer` and `application-developer`). Its current guide names `backend-developer`. This was recorded without editing the catalog; a future importer should block until the owner resolves the primary designation.
- **Database compatibility (superseded by Phase 5B):** the 10 December authorized, read-only production inspection confirmed that `Project.canonicalKey`, ProjectRole, RoleSkill, LearningResource, SkillRelation, DataSource and DatasetImport are absent. It confirmed 10 production projects, 25 ProjectRecommendation rows, 74 CareerRole rows and 222 Skill rows. Production identity and checksum details are recorded in the Phase 5B reports. Neon Console branch identity was supplied by the owner; Neon management API reauthentication was unavailable.
- **Migration:** no guide persistence migration is required for the recommended approach. Local migration `20261203120000_career_intelligence_knowledge_base` already defines Project enrichment and `ProjectRole`; its application to the intended target is unverified. No migration SQL or Prisma schema was changed.
- **Importer:** source-only `scripts/import-career-intelligence.mjs --dry-run` exits before constructing Prisma Client and passed local validation. Write mode uses one interactive transaction (300-second timeout) according to current source; earlier statements that it had no global transaction are superseded. It remains not approved for writes because the live schema lacks required objects and canonical mappings to existing production records are unresolved.
- **Seed caution:** `prisma/seed.mjs` constructs Prisma Client at module scope. The ordinary main `--dry-run` branch prints a plan before its main-path queries, but the `--career-roles-only --dry-run` path performs role reads before its dry-run decision. Do not describe every seed dry-run mode as database-free. No seed was run as part of Phases 5B–5C.
- **Documents:** see `docs/PROJECT_CATALOG_PERSISTENCE_ASSESSMENT.md`, `docs/PROJECT_CATALOG_IMPORTER_CONTRACT.md`, and `docs/PROJECT_CATALOG_MIGRATION_PROPOSAL.md` for the compatibility matrix, proposed importer contract, and no-migration decision.
- **Verification:** offline importer dry-run passed (179 projects, 179 guides, 399 role links); focused catalog/guide tests passed 10/10. No database client was constructed by the importer dry run; no connection, query, migration, seed, import write, or Git publication was performed.

## Phase 5A catalog integrity remediation and importer hardening

- **Primary-role fix:** `e-commerce-api` had two `isPrimary` roles (`backend-developer`, `application-developer`) in the original curated catalog (present before the guide expansion, commit `14b542d`). `backend-developer` was confirmed as the correct primary — the project is a BACKEND-category Python/Django API and its guide already names `backend-developer`. `application-developer` remains a valid secondary link. All other 178 projects already had exactly one primary.
- **Integrity audit:** 179 projects, 179 guides (exact 1:1), 399 role links, 0 duplicate keys/role links, all references resolve, guide `primaryRoleId` matches the project primary for all 179, all rubrics total 100. Details in `docs/PROJECT_CATALOG_INTEGRITY_AUDIT.md`.
- **Technology mapping fix:** the importer no longer copies skill names into `Project.technologies`. It uses an explicit `technologies` array when the source provides one, otherwise derives names only from a curated `TECHNOLOGY_SKILL_KEYS` allowlist of concrete technologies/tools. Result: 170 projects derived, 9 legitimately empty (non-technology projects such as system-design docs and process-testing entries), 0 fabricated. Canonical skill references remain in `requiredSkills`/`prerequisiteSkillIds`/`skillRelations`.
- **Importer hardening:** preflight now rejects duplicate role links, non-single-primary projects, and guide/project primary mismatches; dry-run prints a sha256 content hash and per-entity planned upsert counts; the write path runs the entire catalog write set in one interactive transaction (300s timeout) with `DatasetImport` provenance recording the content hash; database catalog rows whose `canonicalKey` is absent from source are reported as `REMOVED_CANDIDATE` and never silently modified.
- **Legacy seed reconciliation:** `prisma/seed.mjs` contains 10 hand-maintained `project-*` fixture projects (no `canonicalKey`, legacy difficulty vocabulary, concept-overlapping titles such as churn/ETL/dashboard/pipeline). Its ordinary main `--dry-run` exits before database queries and the legacy project block is skipped unless `--include-legacy-projects` is passed. Prisma Client is still constructed at module scope, and `--career-roles-only --dry-run` reads existing roles before its dry-run decision. Recommendation: treat the seed project block as a dev fixture only; the canonical catalog is owned by `prisma/data/projects` + the importer.
- **Verification:** importer `--dry-run` passed with the new gates (content hash `cbd9d843…`); `prisma/seed.mjs --dry-run` exits before any query; focused catalog tests 6/6 including a new single-primary/guide-agreement test; TypeScript, ESLint and `git diff --check` clean. No database connection, migration, seed write, import write, commit, push, or deployment occurred.

## Phase 5C migration forensics and reconciliation planning

- Production's Phase 4 checksum exactly matches the original SQL blob in commit `4432e9b9e32f36b070783e750dabccc73f4f4bda` (`ba38ef98…`). The current file was changed in `14b542dd232e41cdac5ede1fd807a8cec1c1ba31` and hashes to `f53295f2…`. The later edit removes seven destructive ResumeAnalysis column drops, changes array defaults/nullability, makes sectionScore nullable and backfills updatedAt from createdAt. Production schema is consistent with the original bytes. The original commit timestamp postdates the production ledger start, so it proves byte correspondence, not which deployment revision ran.
- The out-of-order settings migration modifies StudentProfile independently; the ledger proves it applied while 051200, 051300 and 051500 remain pending, but Phase 5B did not capture the operator/command or raw logs. Cause remains unknown.
- The cleanup migration archives and then drops four live application tables. Current reported counts are 5 JobOpportunity, 20 JobRecommendation, 8 Notification; JobApplication count is unknown. Phase 5C recommends postponing or replacing this with non-destructive deprecation pending product and recovery decisions.
- Existing production has 10 projects and 25 recommendation rows. Phase 5C proposes preserving all IDs/statuses and using reviewed key mappings; Phase 5B did not collect row-level project identifiers, titles or skill names, so exact project/skill matches remain unverified. A historical seed report identifies five role titles outside the 69-role canonical set; preserve these records.
- Phase 5C added the six analysis and planning documents listed in the final report. No database connection, migration, seed, import, test suite, Git staging/commit/push, branch creation or deployment occurred.
