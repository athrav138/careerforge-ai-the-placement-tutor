# Phase 5B — Neon Identity and Backup Report

**Inspection time:** 10 December 2026, 12:34 Asia/Kolkata (07:04 UTC)  
**Classification:** PASS WITH LIMITATIONS — live read-only connection verified; Neon management API independently unavailable.

## Target and evidence

| Item | Value | Evidence |
| --- | --- | --- |
| Neon project | CareerForge-AI (frosty-star-74114153) | Console information supplied for this phase |
| Branch | production (br-wild-violet-axlka2p6) | Console information supplied for this phase |
| Expected endpoint | ep-fancy-bread-axzex13s | Console information and live connection host |
| Database / role | neondb / neondb_owner | Live SQL identity |
| PostgreSQL | 18.7, aarch64 | Live version() |
| Transaction safety | transaction_read_only=on | Live SQL inside a read-only transaction |
| SQL query connection | Successful using existing pooled .env DATABASE_URL | URL was not displayed or edited |
| Neon management API | UNAUTHORIZED; connection requires reauthentication | Neon MCP response |

The configured host's endpoint ID (after removing Neon's -pooler suffix) matched ep-fancy-bread-axzex13s. SQL independently confirms the database, role, server and endpoint host. SQL does not expose Neon's branch ID; the production branch mapping is based on the Console information supplied with this task, not on an authenticated management API lookup.

The inspection ran SELECT/catalog queries inside an explicit PostgreSQL READ ONLY transaction and rolled it back. No migration, DDL, write, seed, import, restore or credential change was performed.

## Backup and recovery evidence

The owner-supplied Neon Console information reports one saved snapshot:

| Snapshot detail | Reported value |
| --- | --- |
| Name | before-neon-auth-app-integration-2026-10-18 |
| Source branch | production |
| Size | 45.97 MB |
| Expiration | Never |
| PITR/history retention | 6 hours |
| Scheduled snapshots | None |
| Exact snapshot timestamp | Not verified |

The snapshot listing and restore metadata could not be independently re-opened through Neon MCP because that connection requires reauthentication. Do not infer a pre-26 September recovery point from the snapshot name. Restore capability, exact recovery timestamp and independent export availability remain unverified.

## Configuration handling

Only the URL host/endpoint identity and successful connection were used for this inspection. No environment file contents or credential values were emitted. The existing production configuration was not changed. The integration URL was not used.

## Result

**Connection and SQL identity: PASS.**  
**Neon project/branch API verification and restore-point validation: PASS WITH LIMITATIONS.**  
**Production readiness for migrations or catalog import: NOT READY.**
