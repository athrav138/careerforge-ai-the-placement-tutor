# Project Catalog Integrity Audit

**Phase:** 5A · **Date:** 10 December 2026 · **Mode:** offline only — no database access.

## Scope

Canonical sources audited: `prisma/data/projects/projects.json` (179 records), `prisma/data/projects/project-learning-guides.v1.json` (179 guides), `prisma/data/roles/roles.json` (69 roles), `prisma/data/skills/skills.json` (496 skills).

## Before/after counts

| Check | Before Phase 5A | After Phase 5A |
| --- | ---: | ---: |
| Projects | 179 | 179 |
| Guides | 179 | 179 |
| Project→role links | 399 | 399 |
| Projects with exactly one primary role | 178 | **179** |
| Projects with zero or multiple primary roles | 1 (`e-commerce-api`) | 0 |
| Duplicate project keys | 0 | 0 |
| Duplicate guide keys | 0 | 0 |
| Projects without a guide / guides without a project | 0 / 0 | 0 / 0 |
| Duplicate role links within a project | 0 | 0 |
| Unknown role references | 0 | 0 |
| Unknown skill references (projects, guide mappings, prerequisites) | 0 | 0 |
| Invalid `estimatedHours` | 0 | 0 |
| Invalid difficulty values | 0 | 0 |
| Guide `primaryRoleId` ≠ project primary role | 0 | 0 |
| Rubrics not totaling 100 | 0 | 0 |

## Primary-role resolution: `e-commerce-api`

**Evidence:**

- Roles linked: `backend-developer` (primary), `api-developer`, `database-developer`, `blockchain-developer`, `application-developer` (also flagged primary — the defect).
- Project definition: category `BACKEND`, difficulty `INTERMEDIATE`, skills `python`, `django`, `postgresql`, `rest-api`, `database-design`; description "Product catalog API with orders, payments stub, and inventory."
- Guide `primaryRoleId`: `backend-developer`; guide overview/problem statement frame the work as backend developer work.
- Git history: the dual-primary exists in commit `14b542d` (pre-expansion curated catalog of 121 projects). The coverage-expansion generator (`scripts/generate-missing-role-projects.mjs`, commit `7ea6548`) only emits single-primary projects, so the defect is **source data**, not a transformation artifact.

**Decision:** `backend-developer` is objectively the principal learning role — the project is a backend API deliverable. `application-developer` remains a legitimate secondary link (full-lifecycle API work). Corrected `projects.json` so exactly `backend-developer` has `isPrimary: true`. No guide regeneration was needed because the guide already named `backend-developer`; guide↔project consistency re-verified (title, difficulty, primaryRoleId all match).

**Note for owner review:** `blockchain-developer` is a secondary link on a payments-stub API — arguably weak relevance, but secondary links are preserved per scope; flagging for optional future curation, not changed.

## Remaining observations (not defects)

- Multiple projects per role/difficulty band are intentional catalog coverage; uniqueness is on `key` only.
- Guide content uses a shared generated framework; structural validity is fully enforced, domain accuracy still needs educator review.
- `verificationStatus` values present: `VERIFIED`, `CURATED_CONCEPT`.
