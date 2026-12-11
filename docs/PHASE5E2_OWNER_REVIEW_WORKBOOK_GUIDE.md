# Phase 5E.2 owner review workbook guide

This workbook turns the 1,133 authoritative Phase 5E decision records into six CSV batches that are easier to filter and review. It does not approve, reject, or update any mapping. Every `Owner decision` cell starts as `PENDING_OWNER_REVIEW`, and every `Owner rationale` cell is blank. The progress CSV is a separate initial summary; the Phase 5E register remains authoritative.

## Review order and batch contents

| Batch | Rows | What it covers |
| --- | ---: | --- |
| A — High impact | 25 | Three probable Projects, both Excel Skill IDs, all five production-only roles, and all 15 production-only Skills |
| B — Exact roles | 6 | Exact title/seed candidates; still pending owner review |
| C — Exact Skills | 176 | Exact candidates excluding the `Microsoft Excel` row placed in Batch A to show the key collision together |
| D — Role review | 63 | 54 strong-review and 9 possible CareerRole mappings |
| E — Skill review | 29 | 29 strong-review Skills; the possible `excel` row is in Batch A |
| F — Unresolved / preservation | 834 | Seven unsupported Projects, all 787 role-skill links, all 39 project-skill links, and the one recommendation-preservation policy decision |
| **Total** | **1,133** | Each authoritative decision occurs exactly once |

Batch F is large because it contains every relationship decision. Filter its `Entity type`, `Mapping confidence`, and `Recommended review action` columns to review a focused group at a time. Its count ensures no relationship is skipped.

## Confidence and evidence

- **Exact match** means Phase 5D found exact name/title, category, seed, or key evidence according to its recorded classifier. It is a candidate for owner review, not automatic approval.
- **Strong match, review required** means there is supporting evidence but a scope, category, description, or relationship decision remains.
- **Possible match** means limited evidence such as a declared alias/key or partial multi-attribute project evidence; defer if the remaining information is not enough.
- **Production-only / unsupported / unresolved** means no canonical mapping is established. Preserve the production record and its relationships while deciding whether it should remain legacy or needs more evidence.

Evidence references point to a source JSON file and JSON Pointer fragment. Open the referenced Phase 5D/5E/5E.1 artifact to inspect the full record. The summaries are for scanning and do not replace the source evidence.

## Batch A priority items

The three probable Project candidates are:

- `project-data-analyst-sales-dashboard` → proposed `sales-dashboard`; production description hash matches the legacy seed. Canonical difficulty and duration differ; compare objective and technology details before deciding.
- `project-data-engineer-etl-pipeline` → proposed `etl-pipeline`; seed hash matches. Both are ETL work, with differences in difficulty, duration, and technology emphasis.
- `project-data-scientist-churn-model` → proposed `customer-churn-analysis`; seed hash matches. Both concern churn modeling, with differences in difficulty and duration.

These are now sufficiently supported for owner review, but Phase 5D’s detailed top-three candidate arrays did not contain the selected keys. Phase 5E.1 adds all three legacy seed descriptions, all listed candidates, and complete canonical definitions/guides. Keep all three decisions pending until reviewed.

The two Excel records are `cmuh4b9ye0002oe0wid11ubr9` (`excel`, category `CAREER`, one role link) and `seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` (`Microsoft Excel`, category `DATA_ANALYTICS`, six role links). They both propose canonical `excel`, but the categories and role usage differ. Review them together; the current evidence does not establish alias, duplicate, or distinct-concept status. Preserve both IDs and all seven role-skill links pending a decision.

## Recording a decision

Change `Owner decision` only when you have made an explicit choice. Use the decision values for that row’s entity type listed below. Record why in `Owner rationale`; use `Additional evidence required` to note a concrete follow-up. Leave the row pending if uncertain. Do not treat a blank rationale, suggested review action, confidence label, or progress count as approval.

| Entity | Allowed owner decisions |
| --- | --- |
| Project | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW` |
| CareerRole | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` |
| Skill | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` |
| Relationship | `APPROVE_RELATIONSHIP_MAPPING`, `REJECT_RELATIONSHIP_MAPPING`, `KEEP_LEGACY_RELATIONSHIP`, `DEFER_REVIEW` |
| Preservation policy | `APPROVE_PRESERVATION_POLICY`, `REJECT_PRESERVATION_POLICY`, `DEFER_REVIEW` |

`Recommended review action` is guidance for what to inspect next; it is not an owner decision. Keep each original production ID. Approval of a mapping does not authorize changing production or importing data. A separate implementation plan, migration/recovery review, and explicit authorization are still required.

## Preservation rules to keep visible

- Account for all 10 production Project IDs and preserve each Project–Skill pair.
- Preserve all 25 ProjectRecommendations, their IDs and original Project FKs; keep both `COMPLETED` statuses.
- Account for all 74 CareerRole IDs, 222 Skill IDs, 787 role-skill pairs, and 39 project-skill pairs.
- Do not replace production IDs, detach recommendations, drop production-only rows, or apply an ambiguous mapping automatically.

## Returning the workbook

Edit copies of the six batch CSVs and return all six together with `owner-review-progress.csv`. Keep decision IDs and evidence references unchanged. Do not edit the Phase 5D, Phase 5E, or Phase 5E.1 JSON files. The returned CSVs can be validated and compared against the authoritative register before any decision is recorded in a separate reviewed artifact. The progress CSV is an initial snapshot; recalculate its counts after recording decisions rather than relying on its original zero-completion values.
