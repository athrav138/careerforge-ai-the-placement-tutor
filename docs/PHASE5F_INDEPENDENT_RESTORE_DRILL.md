# Phase 5F — Independent Restore Drill & Backup Validation

**Date:** 2026-12-11  
**Backup Directory:** `D:\Mega Project\careerforge-ai-backups\phase5e-20261211`  
**Restore Drill Status:** **BLOCKED** (Backup artifacts and `pg_restore` readability **PASS**; live PostgreSQL restoration **BLOCKED** due to no credentialed isolated PostgreSQL 18 target without creating a Neon branch/database)

---

## 1. Phase 5E Backup Artifact Verification (`PASS`)

All 7 artifacts in `D:\Mega Project\careerforge-ai-backups\phase5e-20261211` were verified read-only without overwriting any file:

| Artifact | Exists | Size (Bytes) | Exact Size Match | SHA-256 Matches `SHA256SUMS.txt` |
| --- | :---: | ---: | :---: | :---: |
| `neondb-full.dump` | Yes | `320,219` | PASS | `0ede8a38bfae8bbea88cab77d788c4de2e817d8e3d4edd5611c4686732ab4de3` (PASS) |
| `neondb-schema.sql` | Yes | `122,555` | PASS | `0cb7a574529ae24e9e040ff734a764c6df90f39f091465e223778e0db09056f0` (PASS) |
| `prisma-migrations-ledger.sql` | Yes | `8,216` | PASS | `0f64580c9bc43b8a553b1760b5176f6a2b33f2e1686ab807aae71c8ebeee2527` (PASS) |
| `job-notification-33rows.sql` | Yes | `17,754` | PASS | `fa970f1223174aed8928cae6397c72c5e88dedc6202e9f78f8d9e64f78f97af4` (PASS) |
| `globals-roles.sql` | Yes | `3,699` | PASS | `57c040c4e27b09f6fba71adeeb7aaea2f103ea96d281db1071a473b28421282b` (PASS) |
| `neondb-full.toc.txt` | Yes | `34,205` | PASS | `48f355e1885783f2afe3fdd44951c422caea6b0042491068ca6ed131d752a7ce` (PASS) |
| `SHA256SUMS.txt` | Yes | `526` | PASS | `9bf1ad21f1a6172b78f5b53e0d0ba0528c7562d979d33c3333a5ed28c6f10016` (self-hash) |

- **TOC & Archive Parity:** `pg_restore.exe --list neondb-full.dump` (exit code `0`) matched `neondb-full.toc.txt` across all `441` active TOC entries (`53` `public` tables, `9` `neon_auth` tables, `62` `TABLE DATA`, `161` indexes, `143` constraints, `80` FKs, `0` sequences).
- **Ledger Export:** `prisma-migrations-ledger.sql` contains `COPY public._prisma_migrations` with **18 rows**.
- **33-Record Export:** `job-notification-33rows.sql` contains `JobOpportunity = 5`, `JobRecommendation = 20`, `JobApplication = 0`, `Notification = 8`.
- **Globals Export:** `globals-roles.sql` contains all **9** roles (`anonymous`, `authenticated`, `authenticator`, `cloud_admin`, `neon_auth`, `neon_service`, `neon_superuser`, `neondb_owner`, `token_roles`) and **19** `GRANT` statements.

---

## 2. Isolated PostgreSQL 18 Environment Check & Restore Drill (`BLOCKED`)

1. **Local Windows Service Inspection:**
   - Command: `Get-Service *postgres*` → `postgresql-x64-18` is `Running`, listening on `0.0.0.0:5432` and `[::]:5432`.
   - Command: `psql.exe -h 127.0.0.1 -p 5432 -U postgres -w -l` → **Exit code `1`**: `psql: error: connection to server at "127.0.0.1", port 5432 failed: fe_sendauth: no password supplied`.
   - `docker` CLI is not installed (`Get-Command docker` failed).
   - No local PostgreSQL credentials exist in `.env` or environment variables.
2. **Neon Constraint:**
   - Per Phase 5F rules, no new Neon branch or temporary Neon database was created.
3. **Result:**
   - **Archive readability:** **PASS** (`pg_restore --list` and `pg_restore --file=-` verified).
   - **Live database restore drill:** **BLOCKED** — no accessible, credentialed, isolated PostgreSQL 18 target exists without creating a Neon branch or obtaining local `postgresql-x64-18` credentials.

### Exact Evidence Required to Clear This Gate
- Obtain authorized credentials for the local `postgresql-x64-18` instance (`127.0.0.1:5432`) or an explicitly authorized isolated PostgreSQL 18 target, confirm it contains no valuable user data, restore `neondb-full.dump` (using `--no-owner` if restoring as a non-superuser, noting `pg_session_jwt` extension availability), and record row counts, `_prisma_migrations` (`18` rows), `Job*`/`Notification` (`33` rows), FKs, indexes, and restore warnings/errors.
