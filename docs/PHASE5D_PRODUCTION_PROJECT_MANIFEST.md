# Phase 5D production project manifest

**Status: inspection complete; import not ready.** This is an inspection record and proposal set. It does not authorize or perform reconciliation writes.

## Scope and provenance

Generated 2026-12-10 from the guarded production endpoint and read-only identity checks documented in [the integrity report](PHASE5D_PRODUCTION_INTEGRITY_REPORT.md). The script verified the approved endpoint ID, database `neondb`, role `neondb_owner`, current production branch metadata supplied in the local environment, and `transaction_read_only=on`. It ran catalog SELECTs in `BEGIN TRANSACTION READ ONLY` and rolled back. It did not read project descriptions into the artifact (only SHA-256 digests), students, resumes, answers, or recommendation content.

The production catalog contains **10 projects**; the repository source contains **179 canonical projects**. Every production ID and original field is retained in [`phase5d-projects.json`](../prisma/data/reconciliation/phase5d-projects.json). Each row includes evidence and ranked candidates, and each proposed mapping still requires owner approval.

| Production project | Proposed canonical key | Finding |
| --- | --- | --- |
| Sales Performance Dashboard | `sales-dashboard` | Probable match; review evidence in JSON |
| Incremental ETL Pipeline | `etl-pipeline` | Probable match; review evidence in JSON |
| Customer Churn Prediction | `customer-churn-analysis` | Probable match; review evidence in JSON |
| Secure REST API Platform | — | Unsupported |
| Cloud Deployment Blueprint | — | Unsupported |
| Web Security Audit Lab | — | Unsupported |
| Continuous Delivery Pipeline | — | Unsupported |
| Accessible Analytics Dashboard | — | Unsupported |
| Job Application Tracker | — | Unsupported |
| Model Inference Service | — | Unsupported |

The three probable mappings were selected only after evaluating title/description token overlap, difficulty vocabulary, role compatibility, and skill overlap. The seven unsupported records have no candidate meeting the evidence threshold. Candidate ranking is not approval and must not be used as an importer mapping automatically. Production IDs must be preserved if an owner later approves any transformation.

Of the 179 repository projects, 176 have no qualifying production candidate and remain repository-only for this comparison. The three probable candidates still require owner review and are not treated as applied mappings.

## Preserve and reconcile

Production role references and project skill IDs are retained. Recommendations continue to refer to their original production project IDs. The audited `requiredSkills` arrays exactly agree with the corresponding join-table pairs for these project rows. No changes were made to production data.

**Owner action:** review each probable match and decide whether to retain as-is, map, or leave unsupported; separately decide how the seven unsupported projects should be handled. No canonical replacement, deduplication, update, or deletion is approved by this report.
