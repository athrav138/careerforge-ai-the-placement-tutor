# Production Rollout Plan — Roadmap Reliability Features

**Prepared**: Phase 22F.1
**Repository**: athrav138/careerforge-ai-the-placement-tutor
**Branch**: main
**Commit**: df75673d274e47dc88cb9eaf8d3d7244897caab5

## Overview

This document outlines the exact steps to deploy the roadmap reliability features (Phase 20, Phase 21, Phase 22A.2) to production. The rollout involves database migrations, environment variable configuration, and Vercel cron setup.

## Current State

### Repository
- Branch: `main`
- Commit: `df75673` (PostgreSQL compatibility fix + local tests)
- Status: Synchronized with `origin/main`

### Production Neon Database
- **Project**: `frosty-star-74114153` (CareerForge-AI)
- **Branch**: `br-wild-violet-axlka2p6` (name: "production")
- **Migration count**: 29 applied
- **Latest migration**: `20261212120000_job_matching_core` (December 11, 2026)
- **Data**: 27 CareerAnalysis rows, 106 RoadmapTask rows

### Integration-Test Neon Database
- **Branch**: `br-sparkling-lake-axf1jtg1` (name: "auth-integration-test")
- **Migration count**: 32 applied
- **Status**: All three pending migrations verified on this branch

## Pending Migrations

### 1. `20261212130000_career_analysis_evidence_snapshot` (Phase 20)

**SQL Operations**:
```sql
ALTER TABLE "CareerAnalysis"
  ADD COLUMN "evidenceMatchScore" INTEGER,
  ADD COLUMN "evidenceCoverage" INTEGER,
  ADD COLUMN "declaredSkillCoverage" INTEGER,
  ADD COLUMN "scoringVersion" TEXT,
  ADD COLUMN "evidenceSnapshot" JSONB;
```

**Impact**:
- **Type**: Additive (adds nullable columns)
- **Existing data**: Unaffected (27 CareerAnalysis rows remain unchanged)
- **Locking**: Minimal (ALTER TABLE with nullable columns on PostgreSQL 15+ is metadata-only, no table rewrite)
- **Execution time**: <1 second expected
- **Dependencies**: None (standalone additive migration)

**Rollback**: Drop columns if necessary (non-destructive to existing data)

### 2. `20261212140000_roadmap_task_verification` (Phase 21)

**SQL Operations**:
```sql
ALTER TABLE "RoadmapTask" ADD COLUMN "verificationState" TEXT;
ALTER TABLE "RoadmapTask" ADD COLUMN "verifiedAt" TIMESTAMP(3);
ALTER TABLE "RoadmapTask" ADD COLUMN "completionCriteria" TEXT;
```

**Impact**:
- **Type**: Additive (adds nullable columns)
- **Existing data**: Unaffected (106 RoadmapTask rows remain unchanged)
- **Locking**: Minimal (metadata-only ALTER TABLE)
- **Execution time**: <1 second expected
- **Dependencies**: None (standalone additive migration)

**Rollback**: Drop columns if necessary (non-destructive to existing data)

### 3. `20261212150000_roadmap_sync_outbox` (Phase 22A.2)

**SQL Operations**:
```sql
CREATE TABLE "RoadmapSyncEvent" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "sourceEventId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RoadmapSyncEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RoadmapSyncEvent_status_nextAttemptAt_idx" ON "RoadmapSyncEvent"("status", "nextAttemptAt");
CREATE INDEX "RoadmapSyncEvent_studentProfileId_idx" ON "RoadmapSyncEvent"("studentProfileId");
```

**Impact**:
- **Type**: Additive (creates new table and indexes)
- **Existing data**: Unaffected (no existing tables modified)
- **Locking**: None (new table creation, no locks on existing tables)
- **Execution time**: <1 second expected
- **Dependencies**: None (standalone table creation)

**Rollback**: DROP TABLE and indexes (non-destructive to existing data)

## Production Backup Plan

### Method: Neon Branch Copy

Neon supports instant branch creation from parent branches. The safest backup method is to create a backup branch from production before migrations.

**Backup command** (via Neon Console or API):
```
Create branch from: br-wild-violet-axlka2p6
Branch name: backup/pre-rollout-[timestamp]
```

**Recovery procedure**:
If migration fails or causes issues:
1. Reset production branch from the backup branch
2. Reset preserves all data to the pre-migration state

**Verification**:
- Verify backup branch has 29 migrations (matching production)
- Verify backup branch has identical data row counts

## Vercel Cron Configuration

### Proposed `vercel.json`

Create `vercel.json` in repository root:

```json
{
  "crons": [
    {
      "path": "/api/roadmap/sync-worker",
      "schedule": "*/2 * * * *"
    }
  ]
}
```

**Schedule justification**:
- Every 2 minutes balances processing latency with resource usage
- Compatible with Vercel Pro plan cron limits
- Adjustable based on event volume after deployment

**Alternative** (via Vercel Dashboard):
- Settings → Cron Jobs → Add New Cron Job
- Path: `/api/roadmap/sync-worker`
- Schedule: `*/2 * * * *`

## Environment Variable Configuration

### Required Production Variables

Add to Vercel Environment Variables (Settings → Environment Variables):

```bash
# Worker authentication (NEW)
ROADMAP_SYNC_WORKER_SECRET=your-random-secret-here
```

**Secret generation**:
```bash
openssl rand -base64 32
# or
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

**Scope**: Production only

**Note**: Do not generate the actual secret during planning. The secret will be generated during deployment execution with approval.

## Exact Execution Sequence

### Step 1: Confirm Production Branch Identity
**Command**: (via Neon Console or MCP read-only)
```
Verify branch ID: br-wild-violet-axlka2p6
Verify migration count: 29
```
**Approval Required**: Yes (verification step, no mutation)

### Step 2: Create Production Backup
**Command**: (via Neon Console)
```
Create branch: backup/pre-rollout-[timestamp]
From: br-wild-violet-axlka2p6
```
**Approval Required**: Yes (backup creation, no production mutation)

### Step 3: Apply Pending Migrations
**Command**: (must be run against production DATABASE_URL)
```bash
DATABASE_URL=$PRODUCTION_DATABASE_URL npx prisma migrate deploy
```
**Approval Required**: Yes (schema mutation)

### Step 4: Verify Migration Ledger
**Command**: (via Neon Console or MCP)
```sql
SELECT count(*)::int AS c FROM public."_prisma_migrations" WHERE rolled_back_at IS NULL;
-- Expected: 32
```
**Approval Required**: Yes (verification step, no mutation)

### Step 5: Verify Schema Columns
**Command**: (via Neon Console or MCP)
```sql
-- CareerAnalysis columns
SELECT count(*)::int AS c FROM information_schema.columns
WHERE table_name = 'CareerAnalysis' AND column_name IN ('evidenceMatchScore','evidenceCoverage','declaredSkillCoverage','scoringVersion','evidenceSnapshot');
-- Expected: 5

-- RoadmapTask columns
SELECT count(*)::int AS c FROM information_schema.columns
WHERE table_name = 'RoadmapTask' AND column_name IN ('verificationState','verifiedAt','completionCriteria');
-- Expected: 3

-- RoadmapSyncEvent table
SELECT to_regclass('public."RoadmapSyncEvent"')::text AS t;
-- Expected: table name (not null)
```
**Approval Required**: Yes (verification step, no mutation)

### Step 6: Configure Worker Secret
**Action**: (via Vercel Dashboard)
```
Settings → Environment Variables → Add Variable
Name: ROADMAP_SYNC_WORKER_SECRET
Value: [generated during execution]
Scope: Production
```
**Approval Required**: Yes (production configuration)

### Step 7: Deploy Cron Configuration
**Action A**: (via repository commit)
```
Add vercel.json to repository
Commit and push to main
Vercel auto-deploys new version
```

**Action B**: (via Vercel Dashboard - alternative)
```
Settings → Cron Jobs → Add New Cron Job
Path: /api/roadmap/sync-worker
Schedule: */2 * * * *
```
**Approval Required**: Yes (production configuration)

### Step 8: Verify Worker Authentication
**Action**: (via Vercel logs or curl test)
```
Test without secret: should return 401
Test with invalid secret: should return 401
Test with valid secret: should return 200
```
**Approval Required**: Yes (verification step)

### Step 9: Monitor Outbox Status
**Action**: (via SQL queries or monitoring dashboard)
```sql
-- Queue depth
SELECT status, COUNT(*) FROM "RoadmapSyncEvent" GROUP BY status;

-- Stuck PROCESSING events
SELECT * FROM "RoadmapSyncEvent" 
WHERE status = 'PROCESSING' AND claimedAt < now() - interval '5 minutes';
```
**Approval Required**: No (monitoring, ongoing operational task)

## Monitoring and Recovery Procedures

### Monitoring Queries

**Queue depth**:
```sql
SELECT status, COUNT(*) AS count 
FROM "RoadmapSyncEvent" 
GROUP BY status;
```

**Stuck PROCESSING events** (should be reclaimed automatically after 5min):
```sql
SELECT id, studentProfileId, claimedAt, attempts 
FROM "RoadmapSyncEvent" 
WHERE status = 'PROCESSING' AND claimedAt < now() - interval '5 minutes';
```

**Failed events** (require manual investigation):
```sql
SELECT id, studentProfileId, eventType, attempts, lastError, createdAt 
FROM "RoadmapSyncEvent" 
WHERE status = 'FAILED' 
ORDER BY createdAt DESC 
LIMIT 10;
```

**Reconciliation missing events**:
```sql
SELECT id, studentProfileId, eventType, createdAt 
FROM "RoadmapSyncEvent" 
WHERE eventType = 'GITHUB_EVIDENCE_SYNCED' 
ORDER BY createdAt DESC 
LIMIT 20;
```

### Recovery Procedures

**Stuck PROCESSING events**:
- Wait 5 minutes for automatic reclaim
- If not reclaimed after 10 minutes, manually update: `UPDATE "RoadmapSyncEvent" SET status = 'PENDING', claimedAt = NULL WHERE id = '<event-id>'`

**FAILED events**:
- Investigate root cause from `lastError` field
- Fix root cause
- Update status to PENDING: `UPDATE "RoadmapSyncEvent" SET status = 'PENDING', claimedAt = NULL WHERE id = '<event-id>'`

**GitHub reconciliation after extended outage**:
- Run worker with `reconcileMode: "all"` via manual API call:
```bash
curl -X POST https://your-domain.com/api/roadmap/sync-worker \
  -H "Authorization: Bearer $ROADMAP_SYNC_WORKER_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"reconcile": true, "reconcileMode": "all"}'
```

## Risks and Mitigations

### Risk 1: Migration Execution Failure
**Mitigation**: Backup branch created before migration; can reset production from backup instantly
**Probability**: Low (additive migrations are safe)

### Risk 2: Worker Secret Misconfiguration
**Mitigation**: Worker fails closed (503) if secret is missing; authentication errors logged
**Probability**: Low (documented procedure)

### Risk 3: Cron Schedule Incompatible with Vercel Plan
**Mitigation**: Vercel Pro plan supports cron; if Free tier, may need alternative scheduling
**Probability**: Unknown (depends on Vercel plan)

### Risk 4: Outbox Growth Unbounded
**Mitigation**: Bounded processing (25 events per run), retry backoff, max attempts; monitor queue depth
**Probability**: Low (mechanisms in place)

### Risk 5: GitHub Reconciliation Gap
**Mitigation**: 7-day stale window with 'all' mode for catch-up; deterministic event IDs prevent duplicates
**Probability**: Low (mechanisms in place)

## Explicit Approvals Required

1. **Step 2**: Backup branch creation approval
2. **Step 3**: Migration application approval (3 migrations)
3. **Step 6**: Worker secret configuration approval
4. **Step 7**: Cron configuration approval

All approvals must be obtained before executing the corresponding step.
