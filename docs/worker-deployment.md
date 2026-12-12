# Roadmap Sync Worker Deployment Guide

## Overview

The roadmap synchronization outbox requires a scheduled worker to process events. The worker endpoint is implemented at `POST /api/roadmap/sync-worker` and includes both outbox draining and GitHub evidence reconciliation.

## Endpoint Details

**URL**: `POST /api/roadmap/sync-worker`

**Authentication**: Bearer token via `Authorization: Bearer $ROADMAP_SYNC_WORKER_SECRET`

**Timeout**: 60 seconds (enforced via Next.js config)

**Dynamic**: Force-dynamic (no caching)

## Authentication

The worker requires a secret configured in the environment:

```bash
ROADMAP_SYNC_WORKER_SECRET=your-random-secret-here
```

Generate a secure secret:
```bash
openssl rand -base64 32
# or
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

The endpoint fails closed (503) if the secret is not configured.

## Request Body (Optional)

```json
{
  "limit": 25,                      // Number of outbox events to process (1-100, default 25)
  "reconcile": true,                // Whether to run GitHub reconciliation (default true)
  "reconcileLimit": 100,           // Number of profiles to scan for reconciliation (1-500, default 100)
  "reconcileMode": "recent",        // 'recent' (default) or 'all' for catch-up
  "reconcileStaleWindowHours": 168  // Stale window in hours (default 168 = 7 days)
}
```

**Reconciliation modes**:
- `recent`: Scans evidence updated within the stale window (default 7 days). Suitable for ongoing operations.
- `all`: Scans all active connections regardless of last sync time. Use for initial catch-up after extended outages.

## Response

```json
{
  "reconciliation": {
    "profilesScanned": 10,
    "missingEventsEnqueued": 2,
    "skippedUpToDate": 8,
    "skippedNoEvidence": 0,
    "errors": 0
  },
  "drain": {
    "claimed": 3,
    "completed": 3,
    "retried": 0,
    "failed": 0
  }
}
```

## Vercel Cron Configuration

Add to `vercel.json`:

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

This runs the worker every 2 minutes. Adjust the schedule based on:
- Event volume (more frequent for high activity)
- Free tier limits (Vercel Free tier has limited cron jobs)
- Processing time (keep under 60s per invocation)

## Environment Variables

Required for production:

```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/dbname

# Worker authentication
ROADMAP_SYNC_WORKER_SECRET=your-secret-here
```

## Logs

The worker emits structured JSON logs:

```json
{"event":"roadmap_sync_worker_reconciliation","profilesScanned":10,"missingEventsEnqueued":2,"skippedUpToDate":8,"skippedNoEvidence":0,"errors":0}
{"event":"roadmap_sync_worker_drain","claimed":3,"completed":3,"retried":0,"failed":0}
```

Errors are logged separately:
```json
{"event":"roadmap_sync_worker_failed","errorCode":"P1001"}
```

## Failure Handling

- **Transient failures**: Events are retried with exponential backoff (30s → 4min, capped at 30min)
- **Max attempts**: After 5 attempts, events transition to FAILED status
- **Expired claims**: Events stuck in PROCESSING for >5min are reclaimed
- **Failed events**: Can be retried by updating status to PENDING (manual operation)

## GitHub Reconciliation

The worker includes GitHub evidence reconciliation to detect and enqueue missing roadmap sync events. This addresses the durability gap where GitHub evidence commits but the outbox event is not enqueued (e.g., process crash).

**Reconciliation logic**:
1. Scans active GitHub connections with recent evidence (default: 7-day window)
2. Checks if a recent GITHUB_EVIDENCE_SYNCED event exists (within 5 minutes)
3. If evidence is newer than the last sync event, enqueues a reconciliation event
4. Uses deterministic sourceEventId for idempotency (connectionId + timestamp)

**Configuration**:
- `staleWindowMs`: 7 days default (configurable, increased from 15 minutes for durability)
- `syncGracePeriodMs`: 5 minutes (grace period after successful sync)
- `limit`: 100 profiles per run (configurable)
- `mode`: 'recent' (default) or 'all' for catch-up after extended outages

## Testing the Worker

Locally (with correct DATABASE_URL and ROADMAP_SYNC_WORKER_SECRET):

```bash
curl -X POST http://localhost:3000/api/roadmap/sync-worker \
  -H "Authorization: Bearer $ROADMAP_SYNC_WORKER_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"limit": 10, "reconcile": true}'
```

## Security Considerations

- **Never commit the secret** to source control
- **Use environment variables** in all environments
- **Rotate secrets** periodically
- **Monitor logs** for unauthorized access attempts (401 responses)
- **Limit cron job access** to trusted IPs if possible (Vercel Cron runs from Vercel's infrastructure)

## Monitoring

Monitor these metrics:
- Queue depth (count of PENDING events)
- Processing rate (events per minute)
- Failed events (should be near zero)
- Reconciliation missing events (should decrease over time as gap closes)

## Current Status

- ✅ Endpoint implemented
- ✅ Authentication configured
- ✅ Bounded processing (limit parameter)
- ✅ Safe repeated invocation
- ✅ Structured logging
- ✅ GitHub reconciliation integrated
- ⏳ Cron configuration pending deployment
- ⏳ Environment variable setup pending deployment
