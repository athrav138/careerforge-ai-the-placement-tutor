# Phase 5E.6 — Batch B owner-review brief

**Purpose:** Present six high-confidence exact CareerRole candidates for explicit owner review. This is a candidate package, not an approval or a recommendation to change production data.

## Batch contents

The companion CSV contains six unique production CareerRole IDs. The Phase 5E source classifies each as `EXACT_MATCH` with `HIGH` confidence and allows the same four owner decision values: `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, and `DEFER_REVIEW`. All six remain `PENDING_OWNER_REVIEW`. No value or rationale has been selected on the owner's behalf.

| Production role | Proposed key | Existing role-skill links | Main review point |
| --- | --- | ---: | --- |
| Network Administrator | `network-administrator` | 10 | Check source description evidence and preserve its distinct role ID. |
| Network Engineer | `network-engineer` | 10 | Same skill-name set as Network Administrator; decide whether the roles remain distinct. |
| QA Engineer | `qa-engineer` | 9 | Same Phase 5D description hash and skill-key set as Software Test Engineer; canonical metadata differs. |
| Software Test Engineer | `software-test-engineer` | 9 | Review jointly with QA Engineer; no alias or merge action is represented by this batch. |
| System Architect | `system-architect` | 7 | Check source description evidence and preserve its distinct role ID. |
| Technical Writer | `technical-writer` | 6 | Check source description evidence and preserve its distinct role ID. |

The source decision records claim normalized description agreement, but mark the raw production descriptions unavailable. Phase 5D supplies description hashes; a hash does not substitute for direct review of the raw text. The source also claims the role-skill key sets match canonical records. The owner should inspect evidence and taxonomy context before selecting an allowed value.

### Joint review caution: QA Engineer and Software Test Engineer

These two candidates share the same Phase 5D description hash and canonical skill-key set. Their titles and keys differ, and canonical role-skill attributes such as proficiency and mandatory status are not identical. This is a duplicate/taxonomy signal requiring explicit consideration. It does not prove a duplicate identity or authorize merging, aliasing, or relationship changes. Preserve both production IDs and their links unless a separately reviewed and authorized plan says otherwise.

### Existing related role caution: networking pair

Network Administrator and Network Engineer have the same listed skill-name set (10 links each). The titles remain distinct and the offline evidence does not decide whether the role scopes are sufficiently distinct. Do not infer equivalence from shared skills.

## Owner review instructions

For each row, record exactly one value supported by that row's source enum and provide a rationale. `DEFER_REVIEW` remains appropriate where the available evidence is insufficient. Review the two potentially colliding pairs together. Keep all original IDs and relationships intact while reviewing.

Do not treat `APPROVE_MAPPING` as an instruction to execute a database mapping. This workbook only records a decision label; any implementation would require a later, separately authorized plan and its safety prerequisites. No decisions are recorded in this package.

## References

- Candidate detail: `docs/PHASE5E6_BATCH_B_CANDIDATES.csv`
- Authoritative source records: `prisma/data/reconciliation/phase5e-role-decisions.json` records 51, 52, 59, 68, 71, and 72.
- Relationship evidence: `prisma/data/reconciliation/phase5d-role-skill-relationships.json` and `phase5e-role-skill-decisions.json`.
- Canonical role and skill metadata: `prisma/data/roles/roles.json`.

