# Project catalog migration decision

## No migration proposed for Phase 4

The recommended persistence model keeps project definitions and the 179 learning guides in version-controlled JSON. The current project listing and stable-key detail routes read those files on the server, and the guide content is not edited per student or queried relationally. The existing `Project` and `ProjectRecommendation` models already represent the database-backed recommendation projection and per-user recommendation state. Adding guide tables or JSON columns is not necessary for the requested behavior.

Therefore this file is a decision record only. It is **not an executable migration proposal** and contains no SQL. No Prisma model or migration file was created or modified for Phase 4.

## Conditional future compatibility work

An exact DB recommendation-to-guide link requires a verified stable project key on the target `Project` row. Local Prisma defines nullable unique `Project.canonicalKey`, and local migration `20261203120000_career_intelligence_knowledge_base` adds it. A repository report dated 9 December 2026 said the then-inspected live schema lacked this field and `ProjectRole`, but the Neon branch was not independently resolved and the schema has not been rechecked.

If a future authorized read-only inspection confirms the intended isolated target still lacks required fields, first compare its exact schema and migration ledger with the existing local migration. Do not create a competing migration or edit historical migration files. Any minimal forward migration, import, or data backfill must have a separate approved design, stable-key mapping, duplicate/orphan report, backup/recovery evidence, and no-cascade preservation plan. The present assessment does not determine that a live migration is needed.

No guide persistence migration should be added unless product requirements change to need shared database editing/publication, DB-side guide queries, or database-owned guide metadata. User-specific progress would require a separately designed ownership model and must not be stored in the shared guide document.

## Not executed

No database connection, migration, seed, import, schema change, or database write occurred during this assessment.
