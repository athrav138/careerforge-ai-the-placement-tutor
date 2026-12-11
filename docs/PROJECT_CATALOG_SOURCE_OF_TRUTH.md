# Project Catalog Source of Truth

**Date:** 10 December 2026 · **Status:** canonical architecture decision (Phase 4) re-affirmed and hardened in Phase 5A.

## Canonical sources

| Data | Canonical file | Consumers |
| --- | --- | --- |
| Project definitions (metadata, role links, skill refs, outcomes, prerequisites) | `prisma/data/projects/projects.json` | `project-guide-service.ts` (dashboard), `import-career-intelligence.mjs` (DB projection), guide generator |
| Learning guides (all instructional content) | `prisma/data/projects/project-learning-guides.v1.json` (`schemaVersion: 1`) | `project-guide-service.ts` detail pages only |
| Roles | `prisma/data/roles/roles.json` | guide service, importer, role APIs |
| Skills | `prisma/data/skills/skills.json` | guide service, importer, skill-gap services |

## Derived / non-canonical artifacts

- `docs/CAREERFORGE_COMPLETE_PROJECT_CATALOG.md` — generated reference document; regenerate via `scripts/generate-project-learning-guides.mjs`, never hand-edit as source.
- `prisma/data/projects/project-learning-guides.v1.json` is itself generated from `projects.json` + roles + skills by `scripts/generate-project-learning-guides.mjs`; edits should go through the generator or be re-validated.
- PostgreSQL `Project`/`ProjectRole` rows are a **derived projection** for recommendation/progress services, joined to the catalog by `Project.canonicalKey`. They are not a second catalog.
- `prisma/seed.mjs` legacy `project-*` rows are dev fixtures only (see importer hardening doc); they must never be treated as catalog data.

## Rules

1. Stable `key` is the only identity. Titles are mutable display text.
2. Every project has exactly one `isPrimary` role; every project has exactly one guide; guide `primaryRoleId` must equal the project primary role.
3. Guide content is never written to the database under the current architecture.
4. User-specific progress lives only in `ProjectRecommendation` (and related user tables), never in catalog files.
5. Catalog changes are Git-reviewed; the importer content hash (`sha256` over all dataset files, printed by `--dry-run` and stored in `DatasetImport.details`) identifies the exact imported snapshot.
