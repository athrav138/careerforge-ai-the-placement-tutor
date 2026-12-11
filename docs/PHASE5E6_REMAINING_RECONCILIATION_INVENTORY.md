# Phase 5E.6 — Remaining reconciliation inventory

**Status: PASS WITH LIMITATIONS — offline decision package only**  
**Prepared:** 2026-12-10

## Scope and method

This inventory is reconciled against the existing Phase 5E owner-decision register (1,133 rows), the Phase 5D/5E manifests, the Phase 5E.2 owner workbook, and the Phase 5E.5 Batch A worksheet and validator. No database connection was attempted. The figures below describe the supplied offline reconciliation package; they are not a complete live production database inventory.

Phase 5E.5 records 25 owner-approved `DEFER_REVIEW` decisions in its separate authoritative worksheet. Those entries remain unresolved for reconciliation. The historical register and workbook remain unchanged with all 1,133 rows still marked `PENDING_OWNER_REVIEW`; they must not be presented as synchronized with the worksheet.

## Decision inventory

| Entity / evidence set | Inspected | Covered by Batch A owner worksheet | Still awaiting owner decision in offline package | Classification and limitation |
| --- | ---: | ---: | ---: | --- |
| Projects | 10 | 3 | 7 | Three Batch A items deferred; seven have no owner decision. No identity is inferred from name or description hash. |
| CareerRoles | 74 | 5 | 69 | Batch A has five deferred production-only roles. Remaining: 6 exact candidates (Batch B), 54 strong review, 9 possible. |
| Skills | 222 | 17 | 205 | Batch A has 15 production-only items and both Excel records deferred jointly. Remaining: 176 exact review candidates, 29 strong, 1 possible. |
| Role-Skill relationships | 787 | 0 | 787 | 51 fully mappable, 669 strong review, 33 possible, 34 production-only. These are classifications, not owner approvals. |
| Project-Skill relationships | 39 | 0 | 39 | 33 unresolved and 6 production-only in the Phase 5E manifest. |
| Recommendation preservation policy | 1 | 0 | 1 | Preservation policy row remains pending in the register; source manifests enumerate 25 recommendations (23 `RECOMMENDED`, 2 `COMPLETED`). |
| **Total** | **1,133** | **25** | **1,108** | Counts are decision rows, not unique database entities. |

The register itself still reports **1,133 pending** decisions because Phase 5E.5 intentionally did not update this historical/generated artifact. “Covered by Batch A” is therefore a cross-reference to the approved worksheet, not a changed register status.

## Other dependent records and limits

- Phase 5D records 25 project recommendations and project-skill / role-skill links. The package preserves IDs and relationship counts but does not provide an exhaustive current query of every foreign-key consumer.
- Phase 5E.1 includes Excel skill identity evidence. The two Excel records remain jointly deferred; the current decision enum has no alias/merge action.
- StudentSkill, aptitude-question, professional-evidence, student-target, and other downstream references are represented only where the offline manifests explicitly expose aggregate or per-record counts. This package does not independently enumerate their complete live production rows or contents.
- The owner workbook and existing evidence do not establish a follow-up owner or due date for deferred decisions.

## Evidence gaps and unsafe classifications

1. **Project identity:** Seven project rows lack sufficient multi-attribute evidence for a safe identity claim; do not use topic similarity or a description hash alone.
2. **Production role descriptions:** For the six Batch B roles, the decision records state a description match, but mark the raw production description unavailable. Phase 5D contains description hashes; raw text was not independently reviewed here.
3. **Role taxonomy collision:** QA Engineer and Software Test Engineer have identical role-description hashes in Phase 5D and the same canonical skill-key set. Their titles differ, and canonical skill importance/proficiency metadata differs. This is a taxonomy review caveat, not proof that either identity should merge.
4. **Skill aliases / composites / invalid-looking values:** The evidence identifies possible spelling, category, aptitude-taxonomy, composite, or invalid-source questions. No label alone justifies renaming, splitting, merging, deletion, or quarantine.
5. **Relationships:** A relationship can only be approved after both endpoint identities and the intended semantics are settled. Aggregate classifications do not authorize remapping.
6. **Synchronization:** No safe, separately authorized workflow currently propagates worksheet decisions to the historical JSON register and CSV workbook. Their pending state remains explicit.

## Policy questions still open

- How should aliases, duplicate identities, and merges be represented while preserving legacy IDs and foreign keys?
- What evidence and approval are required for split/composite skills and invalid or quarantined source records?
- Which category normalization rules are canonical, and who owns taxonomy exceptions?
- Who owns deferred decisions, what follow-up date is required, and how is deferral re-opened?
- What reviewed, idempotent process may synchronize owner decisions into machine-readable registers without rewriting historical evidence?

No policy or schema change is made in Phase 5E.6. Phase 5F and production reconciliation remain blocked.
