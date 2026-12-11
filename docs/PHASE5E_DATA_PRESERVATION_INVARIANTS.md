# Phase 5E data preservation invariants

These invariants are the proposed minimum preservation policy for future implementation. They remain `PENDING_OWNER_REVIEW`; this document does not authorize a migration or import.

## Catalog records

- Preserve all 10 production Project IDs; never replace or delete a Project because a canonical candidate exists.
- Keep unsupported legacy Projects available until a separate owner decision establishes a safe, non-destructive disposition.
- Preserve all 74 CareerRole IDs and all 222 Skill IDs. Do not merge, rename, delete, or recreate them from count-based assumptions.
- Production-only roles/skills remain valid production data until explicitly reviewed.

## Recommendations and links

- Preserve all 25 ProjectRecommendation IDs, original project foreign keys, statuses, and timestamps. The 2 `COMPLETED` rows must remain completed; the other 23 stay at their current status.
- Do not delete recommendations because a Project is unmapped; do not reparent a recommendation or create a duplicate during import.
- Preserve all 787 role-skill and 39 project-skill production pairs, their IDs/endpoints, and their current association. Do not infer RoleSkill importance/proficiency or relationship weights.
- Keep existing requiredSkills arrays and legacy join tables intact until an independently reviewed pair-set reconciliation proves any transition safe.

## Importer and schema

- No importer may silently delete production-only data, replace primary IDs, apply ambiguous mappings automatically, or cascade-delete user-linked history.
- Canonical IDs/keys are attached only through a reviewed, versioned mapping plan. Every before/after diff must account for records and relationship sets.
- Phase 5C’s migration ledger/checksum, schema compatibility, backup/PITR evidence, restore readiness, locking, and rollback prerequisites remain separate gates. Phase 5E did not verify or clear them.
- Any production write requires a separately reviewed execution plan and explicit authorization.
