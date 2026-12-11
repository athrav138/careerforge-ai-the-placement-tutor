# Phase 5E.8 completion report

**Result: PASS WITH LIMITATIONS**  
**Date:** 2026-12-10  
**Scope:** Offline source recovery investigation for six Batch B CareerRoles.

## Outcome

- Six candidates were rechecked against Phase 5D/5E snapshots, relationship manifests, the canonical role catalog, legacy seed code, mapping documentation, and available workspace artifacts.
- Original production descriptions: **0 recovered / 6 not recovered**. Phase 5D stores normalized description hashes only; Phase 5E marks each production description unavailable.
- Other production-derived evidence recovered from the read-only snapshot includes production IDs/titles/domains, description hashes, original Skill IDs and labels, relationship counts, and selected downstream-reference counts.
- Canonical descriptions and responsibilities were recorded separately and clearly labeled as canonical values, not as production source recovery.
- QA Engineer / Software Test Engineer conflict remains unresolved. Canonical evidence adds a collision: the `software-test-engineer` record lists `QA Engineer` as an alternate title while a separate `qa-engineer` canonical key also exists.
- Evidence grades: **4 `PARTIAL_EVIDENCE`, 2 `CONFLICTING_EVIDENCE`, 0 `SUFFICIENT_FOR_OWNER_REVIEW`, 0 `INSUFFICIENT_EVIDENCE`**. No candidate is ready for identity decisions.

## Deliverables

1. `docs/PHASE5E8_BATCH_B_SOURCE_RECOVERY.md`
2. `docs/PHASE5E8_BATCH_B_EVIDENCE_MATRIX.csv`
3. `docs/PHASE5E8_QA_ROLE_CONFLICT_ANALYSIS.md`
4. This report.

## Validation

- `node scripts/validate-phase5e-owner-review.mjs` — PASS, 66 checks.
- `node scripts/validate-phase5e1-evidence.mjs` — PASS, 90 checks, zero production connections.
- `node scripts/validate-phase5e2-owner-workbook.mjs` — PASS, 1,133 unique IDs, all pending.
- `node scripts/validate-phase5e5-batch-a-decisions.mjs` — PASS, 25 valid, 0 invalid, all deferred.
- `node scripts/validate-phase5e6-batch-b.mjs` — PASS, 65 checks, six candidates pending.
- `node scripts/validate-phase5e7-batch-b.mjs` — PASS, 78 checks, six candidates traceable, 4 partial and 2 conflicting.
- `node scripts/validate-phase5e8-source-recovery.mjs` — PASS, 87 checks; six rows, source pointers/hashes/relationships verified, all raw descriptions `NOT_RECOVERED`, QA conflict jointly represented.
- `git diff --check` — PASS; line-ending notices are from unrelated existing working-tree files.

Phase 5D/5E manifests, the Batch A worksheet/register and owner decisions were treated as read-only.

## Limitation and next evidence request

No separate raw production export, description archive, or backup snapshot was present among the inspected repository artifacts. Obtain a scoped, owner-provided read-only export for the six CareerRole IDs, including original descriptions and source provenance. For the QA pair, request the taxonomy/seed rationale plus role-skill metadata and relevant reference counts.

No database connection, SQL, migration, seed, owner decision, mapping, merge, deletion, split, rename, reclassification, production write, or push occurred. **Phase 5F remains blocked.**
