# Phase 5E CareerRole mapping decisions

The complete 74-row decision register is [`phase5e-role-decisions.json`](../prisma/data/reconciliation/phase5e-role-decisions.json). It includes production and proposed canonical titles/keys, Phase 5D classification/evidence, domain and relationship counts, suggested action, and blank owner rationale. All decisions remain pending.

| Phase 5D classification | Rows | Suggested owner handling |
| --- | ---: | --- |
| Exact match | 6 | Review for APPROVE_MAPPING; not automatic |
| Strong match, review required | 54 | DEFER_REVIEW until identity/scope and skill links are checked |
| Possible match | 9 | DEFER_REVIEW; require further evidence |
| Production-only | 5 | KEEP_PRODUCTION_ROLE unless owner chooses otherwise |
| Ambiguous | 0 | — |

The five production-only roles are Business Intelligence Analyst, Cloud Security Engineer, FinTech Engineer, Game Developer, and Robotics Software Engineer. Their status does not mean they are obsolete. No canonical role lacks a production candidate, but most of the 69 candidate keys are review-only. Production descriptions are represented by hashes, so use title, domain, skill links, seed aliases, and owner knowledge to decide; do not infer scope from title alone.

All 74 production role IDs and their relationships must remain intact. The 787 relationship-level decisions are separate and cannot be approved solely because a role row is approved.
