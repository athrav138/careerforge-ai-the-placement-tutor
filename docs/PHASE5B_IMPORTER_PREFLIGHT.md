# Phase 5B — Career Intelligence Importer Preflight

**Inspection time:** 10 December 2026, 12:34 Asia/Kolkata.  
**Verdict:** **NOT READY — production schema is incompatible with the importer.**  
**Scope:** static review of current importer and JSON inputs, reconciled with live read-only schema and aggregate counts. The importer was not run against production.

## Live compatibility matrix

| Importer operation | Expected target / key | Live finding | Result |
| --- | --- | --- | --- |
| Data source upserts | DataSource, unique name | Table absent | BLOCKED |
| Canonical skill upserts | Skill, unique name; aliases/description/technical/parent fields | Table exists with only id, name, category, createdAt | BLOCKED for current payload |
| Career role upserts | CareerRole, canonicalKey | canonicalKey and enrichment columns absent; production has 74 legacy roles vs 69 in source | BLOCKED; identity and conflict reconciliation needed |
| Role-skill upserts | RoleSkill, role/skill pair | Table absent; only legacy relation with 787 rows exists | BLOCKED |
| Skill relation upserts | SkillRelation | Table absent | BLOCKED |
| Project upserts | Project, canonicalKey | canonicalKey and enrichment fields absent; existing 10 rows and recommendation references | BLOCKED |
| Project-role associations | ProjectRole, project/role pair | Table absent; only single legacy careerRoleId on projects | BLOCKED |
| Learning resource writes | LearningResource and resource-skill relation | Tables absent | BLOCKED |
| Provenance/import record | DatasetImport | Table absent | BLOCKED |

The importer’s intended upsert conflict targets cannot resolve because the tables, columns and/or unique constraints are missing. The exact source operation counts must be regenerated from the checked-in importer/data at the time of a future approved run; previous dry-run planning counts are not treated as current production facts here.

## Existing catalog and reference constraints

Production contains 10 legacy projects, 74 CareerRole rows, 222 Skill rows, 787 legacy role-skill links, 39 legacy project-skill links, and 25 ProjectRecommendation rows (23 RECOMMENDED, 2 COMPLETED). All 10 projects have a legacy careerRoleId. The 179-project/69-role/496-skill/399-link repository catalog is a different catalog shape and size.

The importer must not overwrite or delete the 10 legacy projects or their referenced recommendation history. Before schema work, define canonical reconciliation for the 74 existing roles, 222 skills, and 787 legacy mappings, including normalized-key conflicts and preservation of user progress. Project role assignments need a deliberate migration from the legacy single role field into the multi-role relation.

## Importer implementation review

The importer’s single-transaction approach is intended to make catalog writes atomic, but live transaction duration/size and rollback behavior have not been exercised. Current production cannot reach the first required provenance/catalog upsert because the target schema is absent. Transaction atomicity does not make a run compatible or safe by itself.

Review the following before an eventual authorized dry-run/import:

- Schema and all unique conflict targets must be installed and verified on an isolated branch.
- Required Skill, CareerRole, Project and resource references must resolve against canonical IDs.
- Existing rows need explicit update/retain rules; user-linked recommendation rows must remain valid.
- Source/provenance records must be reproducible and auditable.
- Removed catalog entries must not be deleted automatically; deprecation must be reversible and reference-safe.
- Technology and skill name mapping must be deterministic and duplicate-safe.
- Multi-role project assignments must use the new join table only after legacy mapping reconciliation.
- Transaction timeout, expected write volume and rollback must be proven on an isolated database using production-shaped data.

## Migration blockers and order

There are 11 pending migrations, an applied migration checksum mismatch, and an out-of-order applied settings migration. The backup snapshot timestamp and restore point are not verified. The pending cleanup migration archives and drops existing job/notification tables. These are independent blockers; the importer must not be used to bypass them.

Do not run migrate deploy or importer write mode on production as a next step. First reconcile migration SQL/checksums and ordering, review each pending migration and destructive data retention, and establish an independently verified restore path. Then use a verified isolated Neon branch to apply a reviewed migration plan, validate schema and importer dry-run, and perform a separately authorized import test.

## Decision

**Production catalog import: NOT TECHNICALLY READY.** Current live schema lacks required importer targets, and the existing production catalog differs materially from the repository source. The safe next implementation phase is migration reconciliation and a branch-isolated schema compatibility plan, with explicit retention/mapping for existing catalog and user recommendation records. No database writes or migrations occurred in Phase 5B.
