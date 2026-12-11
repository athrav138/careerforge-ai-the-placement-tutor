# Phase 5E owner review guide

**Phase status: PASS WITH LIMITATIONS. Production import remains NOT READY.** This package prepares owner decisions only. All decision fields are initialized to `PENDING_OWNER_REVIEW`; no owner approvals have been made.

## What the evidence establishes

- All 10 Projects, 25 ProjectRecommendations, 74 CareerRoles, 222 Skills, 787 unique role-skill pairs, and 39 project-skill pairs are represented.
- Recommendation state is 23 `RECOMMENDED`, 2 `COMPLETED`; source project references and timestamps are preserved in the source evidence and the preservation policy decision.
- The 787 relationship categories reconcile fully: Phase 5D's 51 + 495 + 207 + 34 = 787. The 702 called out in the assessment are 495 `ROLE_MAPPING_REQUIRES_REVIEW` plus 207 `BOTH_MAPPINGS_REQUIRE_REVIEW`; they are not missing rows. Phase 5E's exclusive endpoint-quality partition is 51 fully mappable + 669 strong-review + 33 possible-review + 34 production-only = 787.
- The 39 project-skill rows are individually represented: 6 `PRODUCTION_ONLY`, 33 `UNRESOLVED`, zero exact or possible canonical matches under the explicit endpoint rule in the manifest.
- The source Phase 5D manifests still match their recorded SHA-256 checksums.

## Issues to resolve before any approval

1. The three probable Project mappings each point to a canonical key that is absent from that production row’s top-three `canonicalCandidates` details. Phase 5D preserves a short evidence list, but not the selected candidate’s full attribute checks. Their owner recommendation is therefore `DEFER_REVIEW`.
2. Production Project descriptions were retained only as hashes. Scope, objectives, and intended outcomes cannot be compared against repository content using the Phase 5D evidence.
3. Two production Skills propose canonical key `excel`: `cmuh4b9ye0002oe0wid11ubr9` (`excel`, possible match) and `seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` (`Microsoft Excel`, exact match). Both are deferred pending an explicit alias/identity decision.
4. Phase 5C backup/recovery and migration-ledger prerequisites remain unresolved. This owner review does not clear them.
5. Phase 5D report metadata is not fully consistent: the integrity report states PostgreSQL 18, while the Phase 5D JSON row-manifest identity objects store `postgresVersion: null`. Also, the Phase 5D integrity Markdown says the previous validator passed 22 checks, while the current Phase 5D validator emits 31. This Phase 5E validation rechecks the recorded Phase 5D manifest hashes; it does not rewrite prior-phase evidence.

## Review files

The full row-level packages are linked below. The consolidated register contains **1,133 pending decisions**: 10 Projects, 74 roles, 222 skills, 787 role-skill relationships, 39 project-skill relationships, and one recommendation-preservation policy. That policy lists all 25 recommendation IDs, original Project IDs, statuses, and lifecycle timestamps without including profile identifiers or student content.

## Review artifact checksums

SHA-256 values for the six generated JSON decision files and all eight Phase 5E Markdown reports are recorded in [`phase5e-review-checksums.json`](../prisma/data/reconciliation/phase5e-review-checksums.json). The checksum manifest does not include its own hash; that hash is reported at completion.

| File | SHA-256 |
| --- | --- |
| `phase5e-project-decisions.json` | `0476340c73afb3d1ab2532814904fcbe70606b73144a265ee88c145df0585625` |
| `phase5e-role-decisions.json` | `195ad6dc6e36d1782f80413a5984dfaf45ccd168b94af645eecef54cf1d04080` |
| `phase5e-skill-decisions.json` | `a163d69acede0529b543f962d1de599e7f3adc052ad4e9550a515173d3483ec2` |
| `phase5e-role-skill-decisions.json` | `1ed0285f085760677e3240e4a80aa1e7450e26715cc10cda377828108455e411` |
| `phase5e-project-skill-decisions.json` | `f00cea2ee8c4cb1b82f3eb267dcbe745f3154521a6a2ddd326ffc2f52578466b` |
| `phase5e-owner-decision-register.json` | `6028b136e6f292f7646d5d6128856942dcaa7e049aa4d1839e7b1ed6c4158cc2` |

Offline validation: `node scripts/validate-phase5e-owner-review.mjs` — **66 checks passed**. Rebuild with `node scripts/build-phase5e-owner-review.mjs`; this reads the Phase 5D manifests and canonical catalogs and does not connect to a database.

- [Project decisions](PHASE5E_PROJECT_MAPPING_DECISIONS.md)
- [Role decisions](PHASE5E_ROLE_MAPPING_DECISIONS.md)
- [Skill decisions](PHASE5E_SKILL_MAPPING_DECISIONS.md)
- [Role-skill reconciliation](PHASE5E_ROLE_SKILL_RECONCILIATION.md)
- [Project-skill reconciliation](PHASE5E_PROJECT_SKILL_RECONCILIATION.md)
- [Preservation invariants](PHASE5E_DATA_PRESERVATION_INVARIANTS.md)
- [Consolidated decision register](PHASE5E_OWNER_DECISION_REGISTER.md)

## Safe next step

The owner can review evidence and fill the decision/rationale fields in the review package. Do not change production IDs or relationships, the Phase 5D source manifests, or canonical catalog data as part of this review. Phase 5F implementation should wait for the project mapping evidence gap to be corrected in a separately reviewed artifact, role/skill identity and duplicate-key decisions to be made, all relationship decisions to be resolved or explicitly retained, preservation invariants to be accepted, and backup/migration prerequisites to be addressed. Any production write needs separate authorization.
