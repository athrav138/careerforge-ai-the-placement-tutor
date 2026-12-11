# Database Seed and Cleanup Report

Production inspection found 74 career roles, 222 skills, 787 role-skill rows, 10 projects, 25 project recommendations, 5 job opportunities, and 20 job recommendations. Existing rows were inspected as aggregates and must be preserved.

The local career-role seed now derives missing canonical skill IDs deterministically from the skill key. This has local regression coverage. No production seed was executed because production schema compatibility and complete owner identity decisions are unresolved. No duplicate/orphan analysis sufficient to justify deletion, unused-table finding, index removal, or cleanup dependency proof was completed. No database object or row was cleaned up.

Required before writes: fresh object-level inventory and identity-aware matching, explicit idempotent insert/update plan with affected-row estimates, FK/query/background-job dependency checks, verified recovery, and post-write reconciliation. Unresolved mappings must not be seeded.
