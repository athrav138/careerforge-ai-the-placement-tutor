# Phase 5D role-skill relationship mapping

The production legacy join table contains **787 unique CareerRole–Skill pairs**. All role and skill endpoints exist. The record-level map and mapping statuses are in [`phase5d-role-skill-relationships.json`](../prisma/data/reconciliation/phase5d-role-skill-relationships.json).

| Classification | Pairs |
| --- | ---: |
| Fully mappable (both ends exact) | 51 |
| Role mapping requires review | 495 |
| Skill mapping requires review | 0 |
| Both mappings require review | 207 |
| Unresolved | 34 |

The `requiredSkills` arrays exactly match their join-table pairs for both `CareerRole` and `Project` in the inspected catalog: zero join-only and zero array-only pairs. There are no orphan pairs or duplicate relationship pairs. This storage-consistency result does not mean that the canonical relationships have been approved.

All 787 production pairs are represented and preserve original IDs. Relationship classifications are proposals derived from endpoint mappings. Do not bulk-replace the join table or arrays from these manifests; owners must first resolve ambiguous, possible, and production-only endpoints.
