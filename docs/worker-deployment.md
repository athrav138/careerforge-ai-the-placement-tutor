# Roadmap Sync Worker Deployment Guide

## Overview

The roadmap synchronization outbox requires a scheduled worker to process events. The worker endpoint is implemented at `GET` and `POST /api/roadmap/sync-worker` and includes outbox draining and optional GitHub evidence reconciliation. GET is intended for Vercel Cron; POST accepts an optional JSON request body.

## Endpoint Details

**URL**: `GET` or `POST /api/roadmap/sync-worker`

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

The endpoint fails closed with 503 if `ROADMAP_SYNC_WORKER_SECRET` is not configured, and returns 401 for missing or incorrect bearer credentials. All responses use `Cache-Control: private, no-store`.

Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` when the Vercel project has `CRON_SECRET` configured. This route checks `ROADMAP_SYNC_WORKER_SECRET`; configure both variable names with the same secret value in the deployment environment. The variable names are not automatically interchangeable. Secret setup and cron activation are separate deployment steps and are not performed by this repository change.

## Request Body (Optional)

```json
{
  "limit": 25,                      // Number of outbox events to process (1-100, default 25)
  "reconcile": true,                // Whether to run GitHub reconciliation (default true)
  "reconcileLimit": 100,           // Number of profiles to scan for reconciliation (1-500, default 100)
  "reconcileMode": "recent",        // 'recent' (default) or 'all' for catch-up
  "reconcileStaleWindowHours": 168  // Recent mode: integer 1-720 hours (default 168 = 7 days)
}
```

**Reconciliation modes**:
- `recent`: Scans evidence updated within the stale window (default 7 days). Suitable for ongoing operations.
- `all`: Scans all active connections regardless of last sync time. Use for initial catch-up after extended outages.

In `recent` mode, `reconcileStaleWindowHours` must be an integer from 1 through 720 (30 days); other supplied values return HTTP 400. Omitted values use 168 hours. In `all` mode the stale window is ignored, and the response reports `staleWindowHours: null`.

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

The current repository `vercel.json` schedule is daily at 03:00 UTC:

```json
{
  "crons": [
    {
      "path": "/api/roadmap/sync-worker",
      "schedule": "0 3 * * *"
    }
  ]
}
```

This differs from the earlier rollout guidance, which specified `*/2 * * * *` (every two minutes). Final schedule selection remains unresolved and requires confirming the outbox processing-latency requirement and the project's Vercel plan. Vercel Hobby permits once-daily cron execution; Pro and Enterprise permit schedules as frequent as once per minute. Keep the configured daily schedule unchanged until that review is complete. Processing remains bounded per invocation and the route has a 60-second maximum duration.

## Environment Variables

Required for production:

```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/dbname

# Worker authentication
ROADMAP_SYNC_WORKER_SECRET=your-secret-here

# Vercel Cron sends this value as a Bearer token; use the same secret value.
CRON_SECRET=your-same-secret-here
```

Keep the two variable values identical in the Vercel environment where the production cron runs. Do not place either value in source control or logs.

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
