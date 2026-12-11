# Phase 5E — Production Recovery Readiness

**Prepared:** 2026-12-11  
**Target:** Neon project `frosty-star-74114153` (`CareerForge-AI`), branch `production` (`br-wild-violet-axlka2p6`), endpoint `ep-fancy-bread-axzex13s.c-4.us-east-2.aws.neon.tech`, database `neondb` (PostgreSQL `18.7`)  
**Vercel Production:** `careerforgeai` (`prj_Q3Kt3JMXBq3jc02qPQZ8K2gwNAcp`), deployment `dpl_8EirDwwrYKzBP9z4zoC5iaSRkqvu`, Git SHA `b5834f7172e731847f91ebac4d97d9845530209d` (`main`)

---

## 1. Executive Summary (Facts vs. Unresolved Gates)

- **Fact — Independent logical backup captured outside Neon:** Using local PostgreSQL `18.6` (`pg_dump`, `pg_dumpall`, `pg_restore`) against the authorized read-only snapshot of `br-wild-violet-axlka2p6`, a complete logical backup was written to `D:\Mega Project\careerforge-ai-backups\phase5e-20261211\` (outside Neon and outside the Git repository).
- **Fact — Archive readability verified (NOT a restore drill):** `pg_restore --list` and `pg_restore --file=-` parsed `neondb-full.dump` (`320,219` bytes) cleanly with exit code `0`, yielding `441` active TOC entries (`755,012` bytes of reconstructed SQL), covering all `53` `public` tables, all `9` `neon_auth` tables, `62` `TABLE DATA` entries, `161` indexes, `143` constraints, `80` foreign keys, `_prisma_migrations` (`18` rows), and all `33` Job/Notification rows.
- **Unresolved Release Gate — Full restore drill NOT performed:** Per project constraints, no temporary Neon branch or new database was created. Archive readability (`pg_restore`) verifies dump integrity and syntax, **not** execution against a live PostgreSQL instance. A real restoration drill in an authorized non-production environment remains an unresolved gate before executing any destructive or ledger-modifying operation.

---

## 2. Neon Native Recovery Capabilities & Limits

| Capability | Verified Value (`describe_project`, `list_branches`, `list_snapshots`, `get_snapshot_schedule`) | Assessment |
| --- | --- | --- |
| **Neon Plan** | `free_v3` (`branches_limit: 10`, branch logical size limit `1 GiB`) | Constrained retention |
| **PITR History Retention** | `21,600` seconds (**6 hours**) | Too short for long multi-day recovery windows |
| **Manual Snapshots** | `1`: `snap-misty-moon-axpfgzjv` (`before-neon-auth-app-integration-2026-10-18`, `2026-10-18T04:02:23Z`, LSN `0/D027F48`, `45,965,312` bytes) | Post-dates Sep 26 Phase 4 migration; predates Dec 9–10 changes |
| **Scheduled Snapshots** | None (`schedule: []`) | No automated periodic checkpoints |
| **Current Branch Size** | `br-wild-violet-axlka2p6`: `39,714,816` bytes (`last_reset_at: 2026-12-09T10:21:17Z`) | Archived `production_old_2026-12-09T10:20:00Z` also present |

---

## 3. Independent Logical Backup Inventory & SHA-256 Checksums

All artifacts are stored outside Neon and outside the Git repository at `D:\Mega Project\careerforge-ai-backups\phase5e-20261211\` (checksum manifest `SHA256SUMS.txt`).

| Artifact | Purpose & Coverage | Size (Bytes) | SHA-256 |
| --- | --- | ---: | --- |
| `neondb-full.dump` | Custom-format compressed (`-Fc`) full logical backup: `public` (`53` tables), `neon_auth` (`9` tables), `pgrst`, `pg_session_jwt` extension, `3` enums, `62` `TABLE DATA` entries, `161` indexes, `143` constraints, `80` FKs | `320,219` | `0ede8a38bfae8bbea88cab77d788c4de2e817d8e3d4edd5611c4686732ab4de3` |
| `neondb-schema.sql` | Plain-SQL (`--schema-only`) full DDL across schemas | `122,555` | `0cb7a574529ae24e9e040ff734a764c6df90f39f091465e223778e0db09056f0` |
| `prisma-migrations-ledger.sql` | Standalone plain-SQL backup of `public._prisma_migrations` (`18` rows: `16` finished, `2` rolled-back attempts) | `8,216` | `0f64580c9bc43b8a553b1760b5176f6a2b33f2e1686ab807aae71c8ebeee2527` |
| `job-notification-33rows.sql` | Standalone plain-SQL backup of `JobOpportunity` (`5`), `JobRecommendation` (`20`), `JobApplication` (`0`), `Notification` (`8`) — `33` rows total | `17,754` | `fa970f1223174aed8928cae6397c72c5e88dedc6202e9f78f8d9e64f78f97af4` |
| `globals-roles.sql` | `pg_dumpall --globals-only --no-role-passwords`: `9` roles, role configs (`statement_timeout`, `search_path`), role memberships | `3,699` | `57c040c4e27b09f6fba71adeeb7aaea2f103ea96d281db1071a473b28421282b` |
| `neondb-full.toc.txt` | `pg_restore --list` Table of Contents (`441` active entries) | `34,205` | `48f355e1885783f2afe3fdd44951c422caea6b0042491068ca6ed131d752a7ce` |

---

## 4. Coverage & Readability Verification

1. **All production schemas and tables:** Verified in `neondb-full.toc.txt` (`53` `public` tables + `9` `neon_auth` tables + `pgrst.pre_config()` + `pg_session_jwt` extension). `auth` schema contains extension-managed functions from `pg_session_jwt` (`0.5.0`) and `0` user tables.
2. **Prisma migration ledger:** Verified in `neondb-full.toc.txt` (`TABLE DATA public _prisma_migrations`) and `prisma-migrations-ledger.sql` (`18` `COPY` rows).
3. **All 33 Job and Notification records:** Verified in `neondb-full.toc.txt` and `job-notification-33rows.sql` (`JobOpportunity = 5`, `JobRecommendation = 20`, `JobApplication = 0`, `Notification = 8`).
4. **Sequences, indexes, constraints, foreign keys:** `information_schema.sequences` returned `0` sequences in `neondb` (models use CUID/UUID `TEXT` IDs). TOC contains `161` `INDEX`, `143` `CONSTRAINT`, and `80` `FK CONSTRAINT` entries.
5. **Database roles & permissions:** `pg_dumpall --globals-only --no-role-passwords` captured `anonymous`, `authenticated`, `authenticator`, `cloud_admin`, `neon_auth`, `neon_service`, `neon_superuser`, `neondb_owner`, `token_roles`, their timeouts/search paths, and `GRANT` memberships. **Platform limitation:** passwords are omitted (`--no-role-passwords`), and Neon platform roles (`cloud_admin`, `neon_service`, `neon_superuser`) cannot be recreated by `neondb_owner` during a standard restore into a Neon-managed instance; a restore onto Neon relies on Neon's branch/role provisioning for platform roles and restores `public` / `neon_auth` objects via `pg_restore --no-owner --role=neondb_owner` (or selective schema restore).
6. **Readability verification:** `pg_restore --list neondb-full.dump` and `pg_restore --file=- neondb-full.dump` both completed with exit code `0`, confirming archive decompression and full SQL reconstruction (`755,012` bytes) with zero corruption.

---

## 5. Repeatable Procedure & Unresolved Restore-Drill Gate

- **Command sequence used (read-only):**
  1. `pg_dump --dbname="$DATABASE_URL_UNPOOLED" --format=custom --compress=6 --file=neondb-full.dump`
  2. `pg_dump --dbname="$DATABASE_URL_UNPOOLED" --format=plain --schema-only --file=neondb-schema.sql`
  3. `pg_dump --dbname="$DATABASE_URL_UNPOOLED" --format=plain --table='public."_prisma_migrations"' --file=prisma-migrations-ledger.sql`
  4. `pg_dump --dbname="$DATABASE_URL_UNPOOLED" --format=plain --table='public."JobOpportunity"' --table='public."JobRecommendation"' --table='public."JobApplication"' --table='public."Notification"' --file=job-notification-33rows.sql`
  5. `pg_dumpall --dbname="$DATABASE_URL_UNPOOLED" --globals-only --no-role-passwords --file=globals-roles.sql`
  6. `pg_restore --list neondb-full.dump > neondb-full.toc.txt` and `pg_restore --file=- neondb-full.dump > nul`
  7. Compute SHA-256 checksums (`SHA256SUMS.txt`).
- **Remaining Gate:** Because no temporary Neon branch or local/disposable PostgreSQL restore target was provisioned in Phase 5E, **a live `pg_restore` execution drill has NOT been performed**. Keep `neondb-full.dump` and `prisma-migrations-ledger.sql` stored securely off-repo and complete a restore drill into an authorized isolated target before executing production changes.

---

## 6. 33-Record Export & Restoration Specification (Job & Notification Tables)

- **Retained live tables (no DROP/archive performed):**
  - `public."JobOpportunity"`: **5 rows**
  - `public."JobRecommendation"`: **20 rows**
  - `public."JobApplication"`: **0 rows**
  - `public."Notification"`: **8 rows**
- **Verified FKs & indexes (`pg_constraint` / `pg_index`, all `convalidated = true`):**
  - `JobRecommendation_studentProfileId_fkey` → `StudentProfile(id) ON UPDATE CASCADE ON DELETE CASCADE`
  - `JobRecommendation_jobId_fkey` → `JobOpportunity(id) ON UPDATE CASCADE ON DELETE CASCADE`
  - `JobApplication_studentProfileId_fkey` → `StudentProfile(id) ON UPDATE CASCADE ON DELETE CASCADE`
  - `JobApplication_jobId_fkey` → `JobOpportunity(id) ON UPDATE CASCADE ON DELETE CASCADE`
  - `Notification_studentProfileId_fkey` → `StudentProfile(id) ON UPDATE CASCADE ON DELETE CASCADE`
  - `0` external triggers, `0` views, and `0` external FKs depend on these 4 tables.
- **Restore order if tables are later dropped and must be restored:**
  1. Ensure `public."StudentProfile"` contains all referenced `studentProfileId` rows (`0` orphans currently).
  2. Recreate table DDL, defaults, and primary keys/indexes in parent-first order (`JobOpportunity`, then `JobRecommendation`, `JobApplication`, `Notification`) from `job-notification-33rows.sql`.
  3. Load `COPY` data for `JobOpportunity` (`5` rows) *before* `JobRecommendation` (`20` rows) and `JobApplication` (`0` rows); load `Notification` (`8` rows).
  4. Apply all 5 `FOREIGN KEY` constraints (`ON UPDATE CASCADE ON DELETE CASCADE`) and all 9 secondary/unique indexes (`JobOpportunity_company_idx`, `JobOpportunity_isActive_idx`, `JobOpportunity_deadline_idx`, `JobRecommendation_studentProfileId_jobId_key`, `JobRecommendation_studentProfileId_matchScore_idx`, `JobRecommendation_jobId_idx`, `JobApplication_studentProfileId_jobId_key`, `JobApplication_studentProfileId_status_idx`, `JobApplication_jobId_idx`, `Notification_studentProfileId_idx`, `Notification_isRead_idx`, `Notification_createdAt_idx`).
  5. Verify row counts (`5 / 20 / 0 / 8`), zero FK violations, and SHA-256 parity against `job-notification-33rows.sql`.
