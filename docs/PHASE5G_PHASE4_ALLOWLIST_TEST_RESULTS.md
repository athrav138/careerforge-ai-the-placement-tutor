# Phase 5G — Phase 4 Allowlist Implementation & Test Results

**Date:** 2026-12-11  
**Status:** **IMPLEMENTED & TESTED LOCALLY (`32/32` PASS)** — Production `_prisma_migrations` and `20260926150140_phase4_assessment_engine/migration.sql` remain **unchanged**.

---

## 1. Implementation Summary

- **File modified:** [migration-preflight.mjs](file:///d:/Mega%20Project/careerforge-ai-the-placement-tutor/scripts/migration-preflight.mjs)
  - Added `APPLIED_CHECKSUM_ALLOWLIST` pinned strictly to:
    - Migration: `20260926150140_phase4_assessment_engine`
    - Historical ledger checksum: `ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c`
    - Current repository checksum: `f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f`
  - Added `evaluateAppliedChecksums(completedEntries, getRepoChecksum)` which rejects all other migration names and all other checksum combinations with `APPLIED_MIGRATION_CHECKSUM_MISMATCH`.
  - Emits an explicit warning (`Accepted documented historical checksum pair...`) and records `allowlistedChecksumMismatches` in JSON output rather than silently hiding the divergence.
  - Guarded `main()` behind `isDirectRun` so local unit tests can import `evaluateAppliedChecksums` without touching any database; direct CLI execution preserves the fail-closed remote guard.
- **Regression test added:** [migration-remediation-contract.spec.ts](file:///d:/Mega%20Project/careerforge-ai-the-placement-tutor/tests/local/migration-remediation-contract.spec.ts) (`Phase 4 checksum allowlist accepts only the exact documented migration and checksum pair`), testing:
  1. Exact documented pair accepted without blocker.
  2. Arbitrary ledger checksum on `20260926150140_phase4_assessment_engine` rejected.
  3. Arbitrary repo checksum on `20260926150140_phase4_assessment_engine` rejected.
  4. Same checksum pair on any other migration name (`20260809173538_init`) rejected.

---

## 2. Test Execution Evidence

- **Command:** `npx playwright test --config=playwright.local-unit.config.ts tests/local/migration-remediation-contract.spec.ts tests/local/resume-analysis-migration-safety.spec.ts tests/local/migration-safety.spec.ts`
  - **Exit code:** `0` (`32 passed` in `1.2s`).
- **Command:** `node scripts/migration-preflight.mjs`
  - **Exit code:** `1` (`Migration preflight failed closed: Refusing non-local database inspection...`), confirming the remote guard remains intact.
