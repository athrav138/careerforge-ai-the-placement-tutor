# Phase 5E role-skill relationship reconciliation

**All 787 production rows reconcile one-to-one.** The source manifest has 787 records, 787 unique `(CareerRole ID, Skill ID)` pairs, zero duplicate/grouped pairs, and zero orphan endpoints. Phase 5E creates a corresponding pending decision row for every source pair in [`phase5e-role-skill-decisions.json`](../prisma/data/reconciliation/phase5e-role-skill-decisions.json).

## Complete classification accounting

| Phase 5D endpoint-mapping classification | Rows | Meaning |
| --- | ---: | --- |
| `FULLY_MAPPABLE` | 51 | Both endpoints have exact candidate identity; owner decision still pending |
| `ROLE_MAPPING_REQUIRES_REVIEW` | 495 | Role endpoint is not exact; Skill endpoint is exact |
| `BOTH_MAPPINGS_REQUIRE_REVIEW` | 207 | Both endpoints are non-exact candidates |
| `UNRESOLVED` | 34 | At least one endpoint has no canonical candidate |
| **Total** | **787** | 51 + 495 + 207 + 34 |

For a mutually exclusive owner-review summary, Phase 5E further partitions those rows by the weaker endpoint: **51 `FULLY_MAPPABLE` + 669 `STRONG_MAPPING_REQUIRES_REVIEW` + 33 `POSSIBLE_MAPPING_REQUIRES_REVIEW` + 34 `PRODUCTION_ONLY` = 787**. The 669 and 33 sum to the 702 review-required rows. The 34 production-only links are unresolved for canonical representation, not discarded: 27 involve a production-only role and 7 a production-only skill.

The **702 rows** questioned in the Phase 5D assessment are exactly **495 + 207**: review-required classes already present in the detailed manifest. They were omitted from the short assessment summary, not omitted from the source data. The 34 unresolved pairs break down into **27** attached to one of the five production-only roles and **7** attached to one of the 15 production-only skills; there are no pairs with both endpoints production-only. There are no grouped/aggregated rows or unclassified pairs. There are zero skill-only Phase 5D review rows because no row had an exact role endpoint paired with a non-exact, non-production-only skill endpoint.

No proficiency, importance, mandatory flag, or weight is inferred. A `FULLY_MAPPABLE` status means only that both endpoint names/keys passed Phase 5D’s exact classifier; owner approval is still required before any representation changes. Preserve each production pair unchanged pending that review.
