# Phase 5E.13 — Batch B recommendation review

**Result: recommendations prepared for owner review.** The existing Phase 5E.12 worksheets were updated in place; no duplicate worksheets were created. All six role identities and all 51 individual RoleSkill relationships have proposed decisions and item-specific rationales. Owner decision fields remain `PENDING`, owner rationales remain blank, and Phase 5F was not started.

## Recommendation counts

- **CareerRole identities:** 4 `DEFER_REVIEW` (Network Administrator, Network Engineer, QA Engineer, Software Test Engineer); 2 `NEEDS_MORE_EVIDENCE` (System Architect, Technical Writer).
- **RoleSkill relationships:** 28 `DEFER_REVIEW` because the mapped role attribution is entangled with the unresolved QA or network identity pair; 23 `NEEDS_MORE_EVIDENCE` because skill relevance is partial or unsupported and/or production relationship evidence does not justify the stored attributes. No role or relationship is recommended `APPROVE` or `REJECT`.
- Unresolved role conflicts remain explicit: Network Administrator / Network Engineer (10 shared Skill IDs, descriptions differ only by punctuation) and QA Engineer / Software Test Engineer (9 shared Skill IDs, identical descriptions/domains, source rationale unavailable). These similarities do not decide identity or mapping.

## Relationship assessment method

Each of the 51 rows now has separate fields for:

- **Relevance:** individual external support (`VERIFIED`, `PARTIAL`, or `NO_EVIDENCE`) and the evidence summary/source links. A direct occupational competency match does not by itself verify the local production link.
- **Proficiency:** the stored value is BASIC on each row; the cited occupational evidence does not establish the required level for this production relationship.
- **Importance:** the stored value is IMPORTANT on each row; the sources do not establish this local ranking.
- **Mandatory status:** the stored value is false on each row; the sources do not establish whether the particular link should be required or optional.
- **Provenance:** every row says `LEGACY_ROLE_MAPPING_UNVERIFIED`, confidence `0.0`, `verifiedAt=NULL`, `reason=NULL`, with the legacy pair present. This is explicitly treated as unverified; a legacy match is not approval.

Accordingly, even the 10 relationships with original external classification `VERIFIED` are not proposed as approved production mappings. Original external grades are preserved separately from revised overall grades and the new proposed decisions. Each relationship rationale includes its role ID, skill ID/name, external support statement, production context/attribute values, provenance status, and why the proposed option follows.

## Validation and preservation

- Role worksheet: **6 rows / 6 unique production IDs**.
- Relationship worksheet: **51 rows / 51 unique role-skill pairs**; pair comparison against the reconciled Phase 5E.10 register found **0 differences**.
- Recommendation fields and rationales: present on **6/6** role rows and **51/51** relationship rows; all values use the allowed option set.
- Owner fields: **0 populated decisions; 0 nonblank owner rationales**.
- Batch A: `node scripts/validate-phase5e5-batch-a-decisions.mjs` — **PASS**, 25 valid, 0 invalid, all 25 remain `DEFER_REVIEW`, broader register remains pending.
- No production data, schema, migrations, seeds, existing IDs, or relationships were changed.

**Stop for owner review. Phase 5F remains blocked** until the owner records and validates the decisions.
