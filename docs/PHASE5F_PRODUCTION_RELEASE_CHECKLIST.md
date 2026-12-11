# Phase 5F — Production Release Checklist

**Date:** 2026-12-11  
**Target:** Neon `frosty-star-74114153` / `br-wild-violet-axlka2p6` & Vercel `careerforgeai` (`b5834f7172e731847f91ebac4d97d9845530209d`)  
**Overall Release Status:** **BLOCKED** (Not ready for `prisma migrate resolve`, `prisma migrate deploy`, or deployment changes)

| # | Release Gate | Status | Evidence & Exact Action Required to Clear |
| --- | --- | --- | --- |
| 1 | **Production deployment & source parity** | **PASS** | `dpl_8EirDwwrYKzBP9z4zoC5iaSRkqvu` (`READY`) at `b5834f7172e731847f91ebac4d97d9845530209d` matches `origin/main` across `prisma/schema.prisma` and all 27 migration directories. |
| 2 | **Phase 5E backup artifact integrity & checksums** | **PASS** | All 7 files in `D:\Mega Project\careerforge-ai-backups\phase5e-20261211\` match exact byte sizes, `SHA256SUMS.txt`, `pg_restore --list` (`441` TOC entries), `18` ledger rows, and `33` Job/Notification rows. |
| 3 | **Independent live restore drill** | **BLOCKED** | Local `postgresql-x64-18` (`127.0.0.1:5432`) failed auth (`fe_sendauth: no password supplied`); no Neon branch/temp DB created per constraint. **Clear by:** restoring `neondb-full.dump` into an authorized isolated PostgreSQL 18 target and verifying counts/FKs/indexes. |
| 4 | **Managed auth backup coverage audit** | **PASS** | Verified `neon_auth` (`9` tables + live data) and `pgrst` are in `neondb-full.dump`; `auth` functions belong to `pg_session_jwt` (`0.5.0`); platform auth control plane & role passwords require Neon-level handling. |
| 5 | **Phase 4 historical checksum strategy** | **BLOCKED** | Narrow allowlist (`20260926150140` + `ba38ef98...` ↔ `f53295f2...`) validated as technically safe. **Clear by:** owner sign-off on Sep 26 legacy column drop + implementing narrow allowlist & tests in `migration-preflight.mjs`. |
| 6 | **Ten history-only migration candidates** | **PASS** *(Revalidated; execution gated)* | All 10 candidates (`101800` → `101200`) verified against live schema/indexes/FKs/invariants. Execution gated on Gates 3 & 5. |
| 7 | **33 Job/Notification records preservation** | **PASS** *(Preserved; cleanup **BLOCKED**)* | All 33 rows intact in production and backed up in `job-notification-33rows.sql`. Cleanup `20261205120000` remains **BLOCKED** pending Gate 3 and owner approval. |
| 8 | **Production migration execution (`migrate resolve` / `deploy`)** | **NOT TESTED** | Intentionally not executed in Phase 5F. |
| 9 | **Post-reconciliation verification** | **NOT TESTED** | Pending authorized execution of Gate 8 (`prisma migrate status`, ledger `26` applied + `2` rolled-back + `1` pending, smoke tests). |
