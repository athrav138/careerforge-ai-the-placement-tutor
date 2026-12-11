# Phase 5D production career role mapping

The read-only inspection found **74 production roles** and **69 repository canonical roles**. Exact title aliases declared in `prisma/seed.mjs` were considered. The full row-level evidence, preserved IDs, relationship counts, and candidate keys are in [`phase5d-roles.json`](../prisma/data/reconciliation/phase5d-roles.json).

| Classification | Count |
| --- | ---: |
| Exact match | 6 |
| Strong match, owner review required | 54 |
| Possible match | 9 |
| Ambiguous | 0 |
| Production-only / no documented candidate | 5 |

No repository-only role without a production candidate was found; the 69 canonical roles each have at least one title/alias candidate, but most remain review-only rather than approved mappings.

The five production-only roles are Business Intelligence Analyst, Cloud Security Engineer, FinTech Engineer, Game Developer, and Robotics Software Engineer. This is not a claim that they are invalid; each may be an intentionally production-specific role. The `ML Engineer` legacy alias maps to the canonical Machine Learning Engineer title and is not counted as production-only.

Every row has `ownerReviewRequired: true`, including exact matches. Descriptions are represented by digests in the manifest. Existing role IDs and all relationship-count indicators are preserved. No canonical key was applied to production.

**Owner decisions:** approve title/alias and skill-set mappings individually; confirm whether the five production-only roles remain supported; decide whether the repository should add canonical entries. Do not delete or rename production roles based on this matching report.
