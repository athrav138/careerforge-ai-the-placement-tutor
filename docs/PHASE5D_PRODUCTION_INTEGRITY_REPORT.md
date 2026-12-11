# Phase 5D production integrity report

**Assessment: PASS WITH LIMITATIONS. Production import remains NOT READY.**

## Read-only identity and execution

Inspection timestamp: `2026-12-10T08:07:39.453Z` UTC. The guarded connection matched endpoint `ep-fancy-bread-axzex13s`, database `neondb`, role `neondb_owner`, and owner-supplied branch metadata for `production` / `br-wild-violet-axlka2p6`. PostgreSQL reported version 18 and `transaction_read_only=on`. All data queries were SELECTs inside a read-only transaction, followed by rollback. No migration, seed, import, or write was executed. The local branch remained `codex/careerforge-code-only`; the zero-byte `i.str))` artifact was preserved.

PostgreSQL itself does not expose Neon project/branch identity through these SQL checks; endpoint and branch identity are bounded by the guarded URL and supplied branch metadata. This is an explicit limitation. The observed SSL library warning says `sslmode=require` is currently treated as `verify-full` and may change semantics in a future major version; the environment was not modified.

## Counts and checks

| Table / relation | Rows |
| --- | ---: |
| Project | 10 |
| ProjectRecommendation | 25 (23 recommended, 2 completed) |
| CareerRole | 74 |
| Skill | 222 |
| CareerRole–Skill join | 787 |
| Project–Skill join | 39 |

IDs and relationship pairs are unique; no normalized duplicate project titles, role titles, or skill names were found. Recommendation-to-project/profile references, project/role skill joins, and skill-ID arrays have no orphans. `requiredSkills` array pairs match corresponding join-table pairs in both Project and CareerRole (zero differences). Schema columns, constraints, and indexes were inspected with the read-only script; the required six-file machine-readable output remains the five row-level manifests plus their checksum manifest.

## Mapping results and limitations

Mappings are proposals only: projects 3 probable / 7 unsupported (176 repository projects have no qualifying production candidate); roles 6 exact / 54 strong-review / 9 possible / 0 ambiguous / 5 production-only (no canonical role lacks a candidate); skills 177 exact / 29 strong-review / 1 possible / 0 ambiguous / 15 production-only (290 canonical skills have no production candidate). Role-skill links: 51 fully mappable, 495 role-review, 207 both-review, 34 unresolved. Owner review is required before any import.

Profile IDs in the recommendation artifact were pseudonymized in memory. No student names, emails, resumes, answer content, or recommendation content were queried. Six principal JSON manifests are accompanied by the read-only summary; the five catalog manifests are checksum-listed in [`phase5d-manifest-checksums.json`](../prisma/data/reconciliation/phase5d-manifest-checksums.json). SHA-256:

| File | SHA-256 |
| --- | --- |
| `phase5d-projects.json` | `d2231ea5a13759cef388aa1df6b2ddff450972cea1ac008183842696c46c15a1` |
| `phase5d-project-recommendations.json` | `9694ed80b88cc551313ef550e301f07cdc997dd93b4b65a1616efeb56d455c9e` |
| `phase5d-roles.json` | `8601bc31af426154f32b1b50a286c48665d9d6c10c93e5541bb8efc8cd32ab10` |
| `phase5d-skills.json` | `ed95aae09e681537513befd39a204e4de2e3d3ec761849c3e8f9d1075fa0c325` |
| `phase5d-role-skill-relationships.json` | `79ba01691f403c8dbfaa2b212fd207307efe926f2fa47ddb643cb0af4bf18152` |
| `phase5d-manifest-checksums.json` | `e0569b11af3d91fb84a601db99fec3db783a384656851a67034eacd983afa457` |

The offline validator [`validate-phase5d-manifests.mjs`](../scripts/validate-phase5d-manifests.mjs) passed 22 checks and verified checksums for the five manifest files. No production mapping has been approved; therefore no import, reconciliation plan for writes, or production execution is authorized by this evidence.
