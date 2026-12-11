# Phase 5E.12 — Batch B owner decision guide

Use the two CSV worksheets to record separate decisions for (1) each CareerRole identity and (2) each individual RoleSkill relationship. The Phase 5E.11 export is evidence of stored production values. It does not establish that a role or mapping was owner-approved: all six CareerRole provenance fields are NULL, and all 51 RoleSkill records have `LEGACY_ROLE_MAPPING_UNVERIFIED`, confidence `0.0`, NULL verification time, and NULL reason.

## Decision options

- **`APPROVE`** — Approve only the exact role identity or relationship described on that row, supported by the cited evidence. For a relationship, this does not approve sibling links. Record the owner's rationale and any scope limits.
- **`REJECT`** — Reject only the proposed identity or relationship. This worksheet does not authorize deleting a production record or link; preserve the existing ID and record what action requires separate authorization.
- **`DEFER_REVIEW`** — Keep the item unresolved for a later review. State the issue or dependency that remains.
- **`NEEDS_MORE_EVIDENCE`** — Do not decide yet; specify the concrete source document, owner explanation, or production evidence needed to decide.

`PENDING` is the initial owner decision value, not an option and not approval. Replace it only after the owner chooses one of the four allowed options and adds a rationale. Keep decisions for distinct role IDs separate even when their descriptions or mappings overlap.

## How to review

1. Review `PHASE5E12_BATCH_B_OWNER_DECISIONS.csv` for the six role identities. For the QA Engineer / Software Test Engineer and Network Administrator / Network Engineer pairs, make an explicit owner decision about whether the source intended distinct roles, overlapping specialisations, or another explanation. The worksheets do not preselect merge or distinction.
2. Review `PHASE5E12_BATCH_B_RELATIONSHIP_DECISIONS.csv` separately, one Skill ID at a time. A role identity decision does not approve its skill links. Consider the external evidence grade and the production `source`, `confidence`, `verifiedAt`, `reason`, proficiency, importance, mandatory flag, and required score.
3. A matching legacy relation means the same pair is present in the legacy table. The production export labels the relation source `LEGACY_ROLE_MAPPING_UNVERIFIED`; do not treat the match as verification.
4. Leave the existing Batch A `DEFER_REVIEW` decisions unchanged. These worksheets cover Batch B only. Phase 5F remains blocked until the required owner decisions are recorded and validated.

The `proposed_decision` / `recommended_decision` fields are evidence-based recommendations for review, not owner decisions. Record owner choices only in `owner_decision` and `owner_rationale`.
