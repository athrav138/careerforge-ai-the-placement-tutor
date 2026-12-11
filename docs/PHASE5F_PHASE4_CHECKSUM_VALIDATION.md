# Phase 5F — Phase 4 Checksum Remediation Validation

**Date:** 2026-12-11  
**Migration:** `20260926150140_phase4_assessment_engine`  
**Result:** **SAFE (as a narrow exact-migration + exact-checksum allowlist in `migration-preflight.mjs`, gated on owner sign-off)** — No code or migration files were modified in Phase 5F.

---

## 1. Artifact Comparison

- **Production `_prisma_migrations` checksum:** `ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c` (`finished_at = 2026-09-26T15:01:43.503Z`, `applied_steps_count = 1`).
- **Original Git SQL (`4432e9b9e32f36b070783e750dabccc73f4f4bda`, `6,504` B):** Matches `ba38ef98...` byte-for-byte. Dropped 7 legacy `ResumeAnalysis` columns (`contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, `structureScore`) and added `sectionScore INTEGER NOT NULL` and `updatedAt TIMESTAMP(3) NOT NULL` without defaults.
- **Current `main` SQL (`14b542dd`, SHA-256 `f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f`):** Retains legacy columns, adds `NOT NULL DEFAULT ARRAY[]::TEXT[]` on 5 arrays, keeps `sectionScore` nullable, backfills `updatedAt` from `createdAt`, wraps in `BEGIN`/`COMMIT`.
- **Subsequent migration (`20261205151000_resume_analysis_legacy_compatibility`, SHA-256 `07624ee0...`):** Drops `NOT NULL` on `sectionScore`, sets `DEFAULT ARRAY[]::TEXT[]` on 5 arrays, normalizes NULLs, sets `NOT NULL`.
- **Current `prisma/schema.prisma` (`ResumeAnalysis`):** `sectionScore Int?`, 5 `String[]` fields, `updatedAt DateTime @updatedAt`, and no legacy columns.
- **Live Neon `br-wild-violet-axlka2p6` (`ResumeAnalysis`):** `2` rows; 7 legacy columns absent; `sectionScore` nullable (`0` NULLs); 5 arrays `NOT NULL DEFAULT ARRAY[]::text[]` (`0` NULLs).

---

## 2. Technical Validation of the Narrow Allowlist Strategy

1. **Why reverting `20260926150140` to `4432e9b9` is unsafe:** Although fresh empty-DB replay (`init` → `4432e9b9` → `051510`) converges to `schema.prisma`, reverting `main` reintroduces `DROP COLUMN` data loss and `NOT NULL` failures on any populated pre-Phase-4 database, and breaks existing safety tests in `tests/local/resume-analysis-migration-safety.spec.ts` and `tests/local/migration-remediation-contract.spec.ts`.
2. **Why keeping `f53295f2...` on `main` + narrow preflight allowlist is safe:**
   - `prisma migrate deploy` only applies migrations missing from `_prisma_migrations`; it does not fail on checksum differences of already-applied migrations.
   - `scripts/migration-preflight.mjs` (lines `114–118`) currently blocks any applied checksum mismatch with `APPLIED_MIGRATION_CHECKSUM_MISMATCH`.
   - A **narrowly scoped** allowlist matching **only** `migration_name === "20260926150140_phase4_assessment_engine"` **and** `ledger.checksum === "ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c"` **and** `local.checksum === "f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f"` (rejecting any other migration or checksum) preserves ledger immutability without weakening global checksum verification.
3. **Implementation deferred:** Per Phase 5F rules, `scripts/migration-preflight.mjs` was **not** modified yet because formal owner sign-off on the Sep 26 legacy column drop is still pending. When authorized, add unit tests covering: (a) accepted exact pair (`ba38ef98...` / `f53295f2...`), (b) rejected arbitrary checksum for `20260926150140`, and (c) rejected mismatch on any other migration.
