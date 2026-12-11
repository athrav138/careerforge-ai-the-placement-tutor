# Phase 5E.9 — Owner-run production export instructions

This is a manual evidence export. Codex did not connect to Neon and must not execute the SQL. The SQL is read-only; it does not authorize reconciliation or production writes.

## Before opening SQL Editor

1. In Neon Console, select the intended **CareerForge-AI** project and the **production** branch. The last recorded Phase 5B report observed database `neondb`, but that report is historical and is not proof of the current Console selection.
2. Independently verify the project, branch name/ID, and database shown by the Console. Record the visible project name/ID, branch name/ID, database name, operator, and export time in the export provenance note. Do not record a connection string or password.
3. If any identity is ambiguous or the branch is not the intended production branch, stop and do not run the export. The read is owner-authorized only for the verified target.

## Inspect and run the SQL

1. Open `docs/PHASE5E9_BATCH_B_OWNER_EXPORT.sql` in the repository and review the whole file. It contains a schema capability query, two core role/relationship queries, a core aggregate-count query, and optional count/relationship queries.
2. Confirm the statements are `SELECT` only. Do not paste credentials or environment values into the file.
3. In Neon Console SQL Editor for the verified project, production branch, and database, paste and run **statement 1 only** first. This query returns public column-availability metadata, not application records.
4. Confirm that `CareerRole` exposes `id`, `title`, `domain`, `description`, `requiredSkills`, `createdAt`, and `updatedAt`, and that `_CareerRoleRequiredSkills` exposes `A` and `B`. If not, stop and have the query reviewed against the actual schema.
5. Run the core CareerRole query, core legacy role-skill query, and core aggregate count query. The row queries are restricted to the six literal CareerRole IDs. Counts are aggregated and do not return student IDs, resumes, answer data, or personal information.
6. Run each `OPTIONAL` query only if the schema capability result confirms every table/column named in that query. Skip it and record `NOT_AVAILABLE_IN_SOURCE` if unavailable. The last Phase 5B inspection found `RoleSkill` and `ProjectRole` absent, but verify current state before deciding.
7. The role query reads optional metadata through `to_jsonb` field access. For each optional field, the result includes its value and a field-present flag. NULL with `false` means unavailable in that schema; NULL with `true` means the source field exists but its row value is null.
8. If an export query reports an error, stop. Do not alter the SQL to guess column names. Save the error text after removing endpoint details, query parameters, and any sensitive content; then request schema review.

## Export and preserve results

Export each result set as CSV or JSON from the SQL Editor, retaining column headers and unmodified values. Suggested files:

- `careerrole-records.csv`
- `careerrole-skills.csv`
- `careerrole-reference-counts.csv`
- `schema-capabilities.csv`
- optional table-specific count files, only for confirmed relations

Keep the six original CareerRole IDs, Skill IDs, and source timestamps unchanged. Include the provenance note with Console-visible project/branch/database identity, UTC export time, operator confirmation, and the Phase 5E.9 query filename/version. Do not include passwords, connection strings, cookies, tokens, unrelated student fields, resume content, or recommendation explanations.

Place accepted files under `prisma/data/reconciliation/owner-review/phase5e9-export/` and provide them for independent review. Do not modify the Phase 5D/5E manifests or the Batch A worksheet/register. Owner export completion does not authorize mapping, merging, or any write.
