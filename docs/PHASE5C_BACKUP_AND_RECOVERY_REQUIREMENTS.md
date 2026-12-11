# Phase 5C — Backup and Recovery Requirements

**Status:** NOT VERIFIED for production migration. This report uses Phase 5B owner-supplied Console details; Phase 5C made no Neon API or database connection.

## Evidence currently available

| Evidence | Phase 5B report |
| --- | --- |
| PITR/history retention | 6 hours |
| Saved snapshot | One: `before-neon-auth-app-integration-2026-10-18` |
| Source | production |
| Size / expiration | Approximately 45.97 MB / Never |
| Scheduled snapshots | None |
| Exact snapshot creation timestamp | Not independently verified |
| Verified restore point before 26 Sep 2026 Phase 4 migration | None established |
| Independent logical export | Not evidenced |
| Restore drill or recoverability test | Not performed/evidenced |

The name is not evidence of a precise timestamp or data coverage. Do not assume this snapshot predates the September 26 migration or contains the dropped ResumeAnalysis legacy columns. The Phase 5B snapshot facts came from user-provided Console information; Neon MCP required reauthentication and did not independently validate the snapshot record.

## Before any future production migration

1. Re-authenticate to Neon Console through the approved secure process and verify the exact project, production branch, snapshot ID, source branch, creation time, expiration, and retention window. Do not expose credentials in reports.
2. Verify a recovery point immediately before the planned change and its relation to existing migration history. Because history retention is only six hours, schedule the operation and validation within a tested recovery window.
3. Establish an independent logical backup/export that includes required schema, table data, constraints/index definitions, migration ledger and role/skill/project mappings. Store it under access controls and retention appropriate to student-linked data.
4. Define RPO/RTO, restore target, ownership and a tested restore procedure. A snapshot listing alone is not a restore test.
5. Run a non-destructive restore/recovery drill in a separately authorized environment in a later phase. Phase 5C itself must not create branches, snapshots or restores.
6. Capture pre-migration invariants: all 10 Project IDs; all 25 recommendation IDs and project FKs/statuses/progress fields; CareerRole/Skill IDs; 787 role-skill and 39 project-skill pair sets; all relevant job/notification row counts including JobApplication; NULL and duplicate checks for affected constraints.
7. Record migration artifact hashes, exact deployment artifact, reviewed migration order, transaction/lock/timeout plan, operator, start/end time, and post-migration validation query results.
8. Define stop conditions and recovery decision authority before execution. Do not reverse migrations by deleting catalog rows or applying destructive “down” SQL when cascades can affect user progress.

## Special data recovery risks

- The original production-applied `20260926150140_phase4_assessment_engine` dropped seven ResumeAnalysis columns. Whether those columns contained values at application time is unknown. A later snapshot may not recover them.
- `20261205120000_remove_unlisted_job_and_notification_modules` drops four source tables after archiving their rows. Confirm archive completeness, schema/index behavior, restore commands, application impact and retention before any approval.
- `20261203140000_module3_skill_gap_integrity` changes SkillGap association and unique-index semantics. Preserve a before-image of mappings before deployment.
- `20261205150000_reconcile_learning_resource_skill_relation` copies join pairs then drops the legacy relation table. Preserve the original pair set.
- `20261205151000_resume_analysis_legacy_compatibility` changes NULL arrays to empty arrays; keep a before-image if the distinction matters.

## Recovery readiness decision

**Production migrations/import: NOT READY.** The saved snapshot and short PITR window do not establish an independently verified rollback path. Recovery evidence, exact restore point and a successful drill must be completed before a production change is proposed for approval.
