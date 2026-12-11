# Phase 5E Project mapping decisions

All 10 production Project rows have a decision record in [`phase5e-project-decisions.json`](../prisma/data/reconciliation/phase5e-project-decisions.json). Every owner field remains `PENDING_OWNER_REVIEW`; no Project ID is replaced.

| Production Project ID | Production title | Proposed canonical key/title | Phase 5D status | Recommendation rows | Suggested owner action |
| --- | --- | --- | --- | ---: | --- |
| `project-backend-api-platform` | Secure REST API Platform | — | Unsupported | 2 | KEEP_LEGACY |
| `project-cloud-engineer-deployment` | Cloud Deployment Blueprint | — | Unsupported | 2 | KEEP_LEGACY |
| `project-cybersecurity-security-audit` | Web Security Audit Lab | — | Unsupported | 2 | KEEP_LEGACY |
| `project-data-analyst-sales-dashboard` | Sales Performance Dashboard | `sales-dashboard` / Sales Analytics Dashboard | Probable | 5 | DEFER_REVIEW |
| `project-data-engineer-etl-pipeline` | Incremental ETL Pipeline | `etl-pipeline` / ETL Data Pipeline | Probable | 2 | DEFER_REVIEW |
| `project-data-scientist-churn-model` | Customer Churn Prediction | `customer-churn-analysis` / Customer Churn Analysis | Probable | 3 | DEFER_REVIEW |
| `project-devops-ci-pipeline` | Continuous Delivery Pipeline | — | Unsupported | 2 | KEEP_LEGACY |
| `project-frontend-accessible-dashboard` | Accessible Analytics Dashboard | — | Unsupported | 3 | KEEP_LEGACY |
| `project-full-stack-job-tracker` | Job Application Tracker | — | Unsupported | 2 | KEEP_LEGACY |
| `project-ml-engineer-model-service` | Model Inference Service | — | Unsupported | 2 | KEEP_LEGACY |

The recommendation counts total 25. Each proposed project match is missing from the production row’s three detailed candidate entries. The Phase 5D evidence list mentions a 0.50 title-token similarity, a primary-role match, and skill overlap (0.25, 0.60, and 0.80 respectively), but does not include the selected candidate’s full check object. The production description is not available for content comparison; only its digest was retained. These matches are therefore review leads, not evidence sufficient to approve mapping.

The decision records compare canonical title, difficulty, category, hours, role/skill keys and learning-guide context where available. Production objectives/scope were not collected, so the comparison records that limitation instead of inferring equivalence. Unsupported projects default to retaining the legacy record. Keep all recommendation FKs attached to their original production project IDs.
