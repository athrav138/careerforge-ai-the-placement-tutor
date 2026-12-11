# Phase 5E — Production Release Checklist

**Prepared:** 2026-12-11  
**Target:** Neon `frosty-star-74114153` / `br-wild-violet-axlka2p6` (`neondb.public`) & Vercel `careerforgeai` (`b5834f7172e731847f91ebac4d97d9845530209d`)  
**Overall Release Status:** **BLOCKED — DO NOT RUN `prisma migrate deploy` OR `prisma migrate resolve` YET**

---

## Release Gate Checklist

| # | Gate Item | Status | Evidence & Remaining Action |
| --- | --- | --- | --- |
| 1 | **Production deployment & source parity** | **PASS** | Vercel `careerforgeai` (`dpl_8EirDwwrYKzBP9z4zoC5iaSRkqvu`) is `READY` on `main` at `b5834f7172e731847f91ebac4d97d9845530209d`, matching `origin/main` across `prisma/schema.prisma` and all 27 migration directories. |
| 2 | **Verified independent backup** | **PASS** | Full custom dump (`neondb-full.dump`, `320,219` B), plain schema (`neondb-schema.sql`, `122,555` B), ledger (`prisma-migrations-ledger.sql`, `8,216` B), 33-row export (`job-notification-33rows.sql`, `17,754` B), and roles/globals (`globals-roles.sql`, `3,699` B) captured outside Neon at `D:\Mega Project\careerforge-ai-backups\phase5e-20261211\`. |
| 3 | **Backup SHA-256 checksums** | **PASS** | Recorded in `SHA256SUMS.txt` (`0ede8a38...` for `neondb-full.dump`, `fa970f12...` for `job-notification-33rows.sql`, `0f64580c...` for `prisma-migrations-ledger.sql`, etc.). |
| 4 | **Backup archive readability (`pg_restore`)** | **PASS** | `pg_restore --list` (`441` active TOC entries across `public`, `neon_auth`, `pgrst`, `pg_session_jwt`) and `pg_restore --file=-` (`755,012` B reconstructed SQL) completed with exit code `0`. |
| 5 | **Live recovery / restore drill** | **BLOCKED** | Archive readability is verified, **not** live restoration. Per Phase 5E constraint, no temporary Neon branch or database was created. Requires an actual non-destructive restore test into an authorized isolated PostgreSQL 18 target before production changes. |
| 6 | **Historical Phase 4 checksum strategy** | **BLOCKED** | Original `4432e9b9` SQL (`ba38ef98...`) recovered, and replay vs. `14b542dd` (`f53295f2...`) analyzed. Blocked pending formal owner sign-off to keep `ba38ef98...` untouched in `_prisma_migrations`, retain `f53295f2...` on `main` (avoiding populated-DB `DROP COLUMN`), and allowlist `ba38ef98...` in preflight. |
| 7 | **Ten-migration reconciliation plan** | **PASS** *(Plan ready; execution gated)* | Exact dependency order (`101800 -> 031200 -> 031400 -> 031430 -> 031445 -> 031500 -> 051300 -> 051500 -> 051510 -> 101200`), checksums, invariants, and preflight checks specified in `PHASE5E_MIGRATION_RECONCILIATION_PLAN.md`. Execution remains gated on Gates 5 & 6. |
| 8 | **Cleanup migration (`20261205120000`) disposition** | **BLOCKED** | Deployed app (`b5834f71`) has zero references to the 4 tables, and all 33 rows are backed up in `job-notification-33rows.sql`, but no restore drill or owner sign-off to archive/drop has occurred. Keep pending. |
| 9 | **Pre-reconciliation production schema verification** | **PASS** | Verified via Neon read-only queries: all 10 candidate migrations' objects, constraints (`convalidated=true`), and indexes (`indisvalid=true, indisready=true`) are live; `LearningResource = 0`, `SkillGap = 0`, `RoleSkill = 787`, `ResumeAnalysis = 2`, `Job* / Notification = 33`. |
| 10 | **Post-reconciliation verification** | **BLOCKED** *(Pending execution)* | Not yet run. After authorized execution of the 10-step `migrate resolve --applied` sequence, must re-verify `_prisma_migrations` (`26` applied + `2` historical rolled-back rows, `1` genuinely pending `20261205120000`), `prisma migrate status`, catalog row invariants, and production read/auth smoke checks. |
