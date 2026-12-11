# Phase 5D owner decisions

**Current decision: retain production state; do not import or reconcile yet.** Phase 5D inspection passed with limitations, but the manifests contain unresolved proposed mappings and no owner approvals.

## Decisions needed

1. **Projects:** approve or reject the three probable mappings in `phase5d-projects.json`; decide whether each of the seven unsupported projects stays production-only, gets a canonical project, or is handled another way. Preserve original IDs and recommendation references absent a separately approved plan.
2. **Roles:** review all 54 strong and 9 possible matches. Confirm the five production-only roles (Business Intelligence Analyst, Cloud Security Engineer, FinTech Engineer, Game Developer, Robotics Software Engineer) and whether each belongs in the canonical catalog.
3. **Skills:** review 29 category mismatches and the one possible alias. Decide separately for each of the 15 production-only labels, including apparent typos and broad or compound values; do not auto-correct them.
4. **Relationships:** approve or reject role-skill mappings only after both endpoint decisions. Do not rewrite the 787 production pairs from the manifest alone.
5. **Recommendation preservation:** confirm the explicit invariant that all 25 recommendation IDs, original project references, statuses, and timestamps are preserved if a later migration is approved.
6. **Import authorization:** only after decisions above, request a separate reviewed write plan, backup/recovery confirmation, migration compatibility review, and explicit execution authorization.

The read-only connection verified endpoint/database/role and read-only mode. Neon branch identity is based on the guarded endpoint and configured metadata, not independently returned by PostgreSQL. No database mutation occurred. Keep the current production data and the zero-byte `i.str))` artifact unchanged while decisions are pending.
