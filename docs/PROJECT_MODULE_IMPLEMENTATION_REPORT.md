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
