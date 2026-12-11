# Phase 5G — Production Release Decision

**Date:** 2026-12-11  
**Overall Production Release Status:** **BLOCKED** (Do NOT run `prisma migrate resolve`, `prisma migrate deploy`, or cleanup migrations)

---

## 1. Gate Summary

| Gate | Status | Notes |
| --- | --- | --- |
| **Phase 4 narrow allowlist & tests** | **PASS** | Implemented in `scripts/migration-preflight.mjs` and verified (`32/32` tests pass); historical SQL & `_prisma_migrations` unchanged. Owner sign-off on Sep 26 legacy column drop still required before execution. |
| **Live local PostgreSQL restore drill** | **BLOCKED** | Local `postgresql-x64-18` (`127.0.0.1:5432`) enforces `scram-sha-256` with no available authorized credentials; no Neon branch/temp DB created. |
| **Neon-specific recovery dependencies** | **UNRESOLVED / DOCUMENTED** | `pg_session_jwt` (`0.5.0`) and Neon Managed Auth control plane require Neon-specific handling outside stock `pg_restore`. |
| **Ten history-only migration candidates** | **ELIGIBLE (GATED)** | `20261018000000`, `20261203120000`, `20261203140000`, `20261203143000`, `20261203144500`, `20261203150000`, `20261205130000`, `20261205150000` (with `_LearningResourceToSkill` provenance note), `20261205151000`, `20261210120000` remain gated on live restore drill + owner sign-off. |
| **33 Job & Notification records (`20261205120000`)** | **PRESERVED / BLOCKED** | All 33 rows (`5 / 20 / 0 / 8`) remain intact in production and backed up in `job-notification-33rows.sql`. Cleanup migration stays pending. |

---

## 2. Required Action to Unblock Phase 6
1. Provide authorized credentials for an isolated PostgreSQL 18 restore target (or explicitly authorize a non-production restore environment) and complete the live `pg_restore` drill of `D:\Mega Project\careerforge-ai-backups\phase5e-20261211\neondb-full.dump`.
2. Record formal owner sign-off on the Sep 26 Phase 4 legacy `ResumeAnalysis` drop and the 10-step `migrate resolve --applied` sequence.
