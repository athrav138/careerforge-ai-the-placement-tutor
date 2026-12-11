# Phase 5E consolidated owner decision register

The consolidated machine-readable register is [`phase5e-owner-decision-register.json`](../prisma/data/reconciliation/phase5e-owner-decision-register.json). It contains **1,133** unique items and every `ownerDecision` and `reviewStatus` is initially `PENDING_OWNER_REVIEW`.

| Entity type | Pending decisions |
| --- | ---: |
| Projects | 10 |
| CareerRoles | 74 |
| Skills | 222 |
| CareerRole–Skill relationships | 787 |
| Project–Skill relationships | 39 |
| ProjectRecommendation preservation policy | 1 |
| **Total** | **1,133** |

Each item has a stable decision ID, production reference, proposed canonical key when available, source evidence reference, suggested owner action, empty rationale, and allowed decision values. The suggested action is not an applied decision. Recommendation policy is summarized without student profile IDs or personal data.

## Prioritize review

1. Confirm the preservation invariants, especially all recommendation references/statuses and all 826 catalog relationships.
2. Resolve the three probable Project candidates. Their selected keys are absent from their Phase 5D candidate-detail arrays, and the production descriptions/objectives were not retained for scope comparison. Obtain a separately reviewed mapping analysis before approval.
3. Decide the Excel identity collision and review the remaining exact/strong/possible skill candidates.
4. Review the 6 exact, 54 strong, and 9 possible role candidates, then decide the five production-only roles.
5. Resolve each relationship using the decisions for both endpoints; preserve unresolved relationships in place.

## Evidence sufficiency and Phase 5F gate

The 6 exact role and 177 exact skill rows are sufficiently evidenced to present for owner approval, but are not pre-approved. Strong/possible matches, the duplicate Excel candidates, and production-only records require owner/domain decisions. The three probable Project rows need better candidate evidence; the seven unsupported Projects should remain legacy pending further evidence or an explicit KEEP_LEGACY decision. Relationship decisions follow endpoint decisions.

**Phase 5F should not begin with mapping-dependent schema/importer changes until the owner resolves the project evidence gap, approves or rejects identity mappings and the Excel conflict, decides preservation policy, and explicitly retains or maps all production-only/unresolved records.** Backup/recovery and migration-history gates remain outstanding regardless of owner mapping decisions.
