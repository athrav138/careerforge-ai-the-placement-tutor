# CareerForge AI — Production Operations & Readiness Audit

**Audit Date:** 2026-12-17  
**Repository:** `athrav138/careerforge-ai-the-placement-tutor`  
**Working Branch:** `codex/release-preview-20261216`  
**Base Commit:** `0b1c5d3b727294aee55f94e0697851c0c1aaa3fa` (`security: harden APIs and verify account isolation`)  
**Production Branch (`origin/main`):** `cca4fe1b51a6bebc22568e9c08be16726cb58bac`  
**Final Release Recommendation:** **HOLD**

> **Application-module status update (2026-12-17):** This working checkout has retired the GitHub and LinkedIn application modules. No deployment or production/preview change was made. The provider rows, callbacks, OAuth environment names, and integration owner steps in this report describe the earlier production baseline and are superseded for this checkout. GitHub Actions references in the backup sections are the repository CI platform and remain relevant.

---

## 1. Verified Production Configuration

- **Neon Production Project:** `frosty-star-74114153` (`CareerForge-AI`, `aws-us-east-2`, PostgreSQL 18)
  - **Production Branch:** `br-wild-violet-axlka2p6` (`production`), `current_state: ready`, `protected: false` (Vercel integration restricts `delete`, `delete-rw-endpoint`, and `move-rw-endpoint-using-api`).
  - **Migrations:** 34/34 finished migrations in `_prisma_migrations` (including `20261210120000_github_portfolio_intelligence` and `20261214120000_github_app_public_auth`). Two historical rolled-back rows from September 2026 (`20260925210000_complete_student_profile` and `20260926153000_phase4_2_assessment_engine`) were subsequently resolved and finished. **Do not reapply migrations.**
  - **Neon Auth (Read-Only):** Better Auth (`983c7a57-9e53-425f-90b5-d4c3a3db0c38`), `email_password.enabled: true` (`verify_email_on_sign_up: false`, `verify_email_on_sign_in: false`), Google OAuth (`type: shared`), `trusted_origins` configured for `https://careerforge-ai-the-placement-tutor.vercel.app` and preview deployments, `allow_localhost: true`.
  - **Neon Preview Branch:** `br-twilight-boat-axqo5k9i` (`preview/codex/release-preview-20261216`, created by Vercel on `2026-12-16T17:50:34Z`).
- **Vercel Production Configuration:** **UNVERIFIED (Access Unavailable)**
  - `vercel` CLI is not installed locally and no `.vercel/` link or Vercel API token exists in this environment.
  - Repository `vercel.json` configures one cron: `GET /api/roadmap/sync-worker` at `0 3 * * *` (daily 03:00 UTC).
  - `next.config.mjs` now configures `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `X-DNS-Prefetch-Control: off`.

---

## 2. Backup and Restore Readiness

- **Current Neon Backup State (`br-wild-violet-axlka2p6`):**
  - **Manual Snapshots:** 1 (`snap-misty-moon-axpfgzjv`, `before-neon-auth-app-integration-2026-10-18`, created `2026-10-18T04:02:42Z`, ~45.9 MB). **Stale** — pre-dates November/December schema and data changes.
  - **Scheduled Snapshot Rules:** `schedule: []` (**none configured**).
  - **Point-in-Time Recovery (PITR):** `history_retention_seconds: 21600` (6 hours).
  - **Backup Branches:** `backup/pre-rollout-2026-12-12` (`br-bold-waterfall-axtldrp6`) exists.
- **Restore Drill Evidence (`docs/BACKUP_RESTORE_DRILL_RESULTS.md`):**
  - Historical restore drill (2026-12-13) restored a Neon dump via `pg_restore --no-owner --no-privileges --no-comments --exit-on-error` into an isolated temporary branch (`careerforge_restore_test`), verified SHA-256 checksums, and produced a reusable backup artifact.
- **Proposed & Attempted Changes (Authorized by Owner on 2026-12-17 — Blocked by Neon Plan Limits):**
  1. **Branch Protection (`protected: true`):** Attempted via Neon MCP `update_branch` -> **HTTP 422 (`Protected branches aren't available on your current plan. Upgrade your plan to protect branches.`)**. Note: Vercel integration still restricts `delete`, `delete-rw-endpoint`, and `move-rw-endpoint-using-api` on `br-wild-violet-axlka2p6`.
  2. **Automated Daily Snapshots (`set_snapshot_schedule`):** Attempted daily 02:00 UTC schedule with 7-day retention (`604800s`) -> **HTTP 404 (`backup schedule creation is not enabled for this project`)**.
  3. **Fresh Manual Snapshot (`create_snapshot`):** Attempted `pre-release-baseline-2026-12-17` -> **HTTP 422 (`snapshots limit exceeded`)** because the current plan allows 1 manual snapshot (`snap-misty-moon-axpfgzjv` from 2026-10-18). Do **not** delete the existing snapshot without explicit owner instruction.
- **External Automated Backup Implementation (Added 2026-12-17):**
  - **Architecture:** `.github/workflows/production-backup.yml` (daily `02:00 UTC` + `workflow_dispatch`) runs `pg_dump` (PostgreSQL 18) using a dedicated least-privilege `NEON_BACKUP_DATABASE_URL` secret, encrypts the dump with `AES-256-GCM` (`scripts/backup-crypto.mjs` + `BACKUP_ENCRYPTION_KEY`), verifies non-empty size + `pg_restore --list` + decryption round-trip SHA-256 parity, uploads encrypted artifacts (`*.dump.enc` + `*.sha256`) with **14-day retention**, and triggers optional failure alerts via `BACKUP_ALERT_WEBHOOK_URL`.
  - **Controlled Backup & Restore Acceptance (2026-12-17):**
    - `pg_dump` (`1,348,852` bytes, `470` TOC entries, SHA-256 `17e541811574de36dde3f836e2cbaab3eca1dd2e9b242a7418b92ede3d7a5d56`) -> encrypted (`1,348,902` bytes, SHA-256 `4639629067325f997199a9470802c2473374c795095713edb0c813da5f4b3778`) -> decrypted round-trip checksum match `true`.
    - Restored with `pg_restore --no-owner --no-privileges --no-comments --exit-on-error` (exit code `0`) into isolated database `restore_verify_20261217` on temporary branch `br-morning-credit-axqnp7oc` (`backup-restore-verify-20261217`).
    - Verified parity against production: `34/34` finished migrations, `59` public tables, `33` `"User"` rows, `33` `"StudentProfile"` rows, `1` `"GitHubConnection"` row. No production data or snapshots modified.
  - **Workflow Review & Hardening:** `.github/workflows/production-backup.yml` uses `AES-256-GCM` (`scripts/backup-crypto.mjs`), `trap` + `if: always()` plaintext cleanup, 14-day artifact retention, and secret-free failure alerts. `tests/local/backup-crypto.spec.ts` (1/1 passed) verifies empty, wrong-key, and corrupted-file rejection.
  - **Independent Storage Recommendation:** Pair GitHub Actions artifacts with an independently controlled S3-compatible bucket (write-only `PutObject` runner IAM, 14-day lifecycle rule, client-side AES-256-GCM key separation) — documented in `docs/BACKUP_RESTORE_DRILL_RESULTS.md`.
  - **Activation Requirement (Pending):** `gh` CLI is not installed locally and the workflow has not yet been pushed/run on GitHub. Owner must create the least-privilege `backup_reader` Postgres role, add GitHub Secrets (`NEON_BACKUP_DATABASE_URL`, `BACKUP_ENCRYPTION_KEY`, optional `BACKUP_ALERT_WEBHOOK_URL`), push the branch, and run one `workflow_dispatch` to confirm CI execution. Preserve `br-morning-credit-axqnp7oc` until owner review.
- **Restore Procedure:** Documented in `docs/BACKUP_RESTORE_DRILL_PROCEDURE.md` and `docs/BACKUP_RESTORE_DRILL_RESULTS.md`.

---

## 3. Live Integration Acceptance Evidence

No external provider flows were simulated. Local contract/unit tests pass, while live provider acceptance remains **Pending** until executed with authorized accounts on the preview/production URL:

| Integration | Local Contract Status | Live Acceptance Status | Manual Verification Steps Required |
| --- | --- | --- | --- |
| **Google OAuth (Neon shared)** | **PASS** | **Pending (Owner Browser)** | On preview URL `/login`, click Google sign-in, complete consent, verify `/auth/callback` creates/loads `StudentProfile` and lands on `/dashboard`. |
| **GitHub application integration** | **Retired in this checkout** | **Not applicable to current source** | No connection page, OAuth callback, API routes, synchronization, or active provider configuration remains in this checkout. No deployment was performed. |
| **LinkedIn application integration** | **Retired in this checkout** | **Not applicable to current source** | No connection page, OAuth callback, import API, or active provider configuration remains in this checkout. No deployment was performed. |
| **Gemini AI & Mock Interviews** | **PASS** | **Pending (Live Preview)** | Run a mock interview session (`/dashboard/interview`) and AI mentor message (`/dashboard/mentor`) with live `GEMINI_API_KEY`; verify persisted scores, feedback, and timeout handling. |
| **Scheduled Cron & Worker Auth** | **PASS** | **Pending (Vercel Cron)** | Confirm `CRON_SECRET` / `ROADMAP_SYNC_WORKER_SECRET` in Vercel, trigger `/api/roadmap/sync-worker` via Vercel Cron / authorized `Bearer` request, and verify `200` JSON summary. |

---

## 4. Remaining Rate-Limit Coverage

- **Completed:** `src/app/api/mentor/conversations/[id]/messages/route.ts` now uses Postgres-backed `cooldownRemainingMs` (`src/lib/rate-limit.ts`) querying `MentorMessage.createdAt` (5s cooldown, returns `429` + `Retry-After`).
- **Remaining 4 Areas — Strategy Comparison & Recommendation:**

| Endpoint | Current State | Recommended Production Strategy | Rationale |
| --- | --- | --- | --- |
| `src/app/api/portfolio/summary-suggestion/route.ts` | In-memory `Map` (20s/user) | **Vercel WAF / Firewall rate limit** (or Upstash Redis if per-user key needed) | Stateless Gemini call; no existing timestamp column in DB. Avoids adding a Prisma migration solely for rate limiting. |
| `src/app/api/profile-optimizer/suggestions/route.ts` | In-memory `Map` (20s/user) | **Vercel WAF / Firewall rate limit** (or Upstash Redis) | Same as above: stateless Gemini call, multi-instance safe at platform edge without DB write load. |
| `src/app/api/jobs/sync/route.ts` | In-memory `jobSyncCooldownRemaining()` | **Admin/Cron-only route** (already requires `JOB_SYNC_WORKER_SECRET \|\| CRON_SECRET`, rejects students with `403`) | Low abuse surface; optionally persist last sync timestamp in DB or keep worker-secret gated. |
| `src/app/login/actions.ts` | Relies on Neon Auth upstream limits | **Vercel WAF / Firewall rate limit** on `/login`, `/register`, `/forgot-password` by IP | Protects auth endpoints at the edge before invoking Neon Auth; avoids DB load from unauthenticated floods. |

---

## 5. Privacy-Policy Owner Decisions & Repository Cleanup

- **Repository Cleanup Completed:** Inspected and removed two confirmed unused root shell-redirection artifacts: `0)` (62 bytes, `src\app\actions.ts:5:...`) and `typeof` (0 bytes).
- **Privacy Policy (`/privacy-policy`) Owner Decisions Required:**
  1. Remove `"Draft for review — not approved for publication"` banner only after legal/owner sign-off.
  2. Define explicit **retention periods** for resumes, student profiles, and practice/interview records.
  3. The privacy page now describes the retired integrations as absent from current features; the draft still needs its other legal and retention decisions.
  4. Decide **self-service account deletion** and **data export SLA** (currently email-request based).
  5. Confirm operator legal name, postal address, minimum-age policy, and final subprocessor disclosures for services used by the current application (Neon, Vercel, configured object storage, and Google Gemini).

---

## 6. Unresolved External-Access Blockers

1. **Vercel CLI / Dashboard Access:** Unavailable in this environment; prevents verifying live deployment SHA, env vars, callback URLs, cron execution, and rollback configuration.
2. **External Provider Browser Sessions:** Google OAuth requires interactive browser login/consent by the owner/authorized tester. GitHub/LinkedIn application authorization is not part of the current checkout.

---

## 7. Exact Owner Actions Required

1. **Vercel Dashboard:** Verify production Git branch, confirm current app env var names (`DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `NEXT_PUBLIC_SITE_URL`, `GEMINI_API_KEY`, `ROADMAP_SYNC_WORKER_SECRET`/`CRON_SECRET`, and configured object-storage vars), verify the current auth callback setup, and confirm rollback target. Do not configure the retired GitHub/LinkedIn application variables for this checkout.
2. **External Backup Secrets & First Scheduled Run (Owner Action):** Add GitHub Actions secrets `NEON_BACKUP_DATABASE_URL` (dedicated least-privilege read-only Postgres role), `BACKUP_ENCRYPTION_KEY` (>= 16 chars), and optional `BACKUP_ALERT_WEBHOOK_URL`; trigger `production-backup.yml` via `workflow_dispatch` to verify automated execution. (Optionally delete temporary verification branch `br-morning-credit-axqnp7oc` in Neon Console.)
3. **Live Browser Acceptance:** Execute the current Google Auth, Gemini, and scheduled-worker checks in Section 3 on an approved preview deployment and record results. The two retired integration rows are historical and are not manual checks for the current checkout.
4. **Rate-Limit & Privacy Decisions:** Configure Vercel WAF rate-limit rules for `/login`, `/register`, `/forgot-password`, `/api/portfolio/summary-suggestion`, and `/api/profile-optimizer/suggestions` (or authorize Upstash/DB migration), and supply final `/privacy-policy` operator/retention decisions.

---

## 8. Final Test and Build Results (Observed After Final Edit)

| Check | Command | Result | Exit Code |
| --- | --- | --- | --- |
| Prisma Schema Validation | `npx prisma validate` | Passed | `0` |
| TypeScript Check | `npx tsc --noEmit` | Passed (0 errors) | `0` |
| ESLint | `npm run lint` | Passed (0 errors) | `0` |
| Production Build | `npm run build` | Passed (88 static pages) | `0` |
| Dependency Audit | `npm audit --omit=dev` & `npm audit` | 0 vulnerabilities | `0` |
| Local Playwright Unit Suite | `npm run test:local` | **393/393 passed** | `0` |
| Offline Browser & API Suite | `npm run test:offline` | **28/28 passed** | `0` |

---

## 9. Prioritized Blocker Register

| Priority | Blocker | Status |
| --- | --- | --- |
| **P0 (Critical)** | Production vs Preview parity (production remains the earlier deployed baseline; this checkout's module retirement is not deployed) | **Awaiting owner decision** |
| **P1 (High)** | Vercel production configuration & env var verification | **Awaiting external provider access** |
| **P1 (High)** | External encrypted backup workflow & isolated restore drill | **Implemented & Locally Verified** (Awaiting GitHub Secrets `NEON_BACKUP_DATABASE_URL`, `BACKUP_ENCRYPTION_KEY` for scheduled CI runs) |
| **P1 (High)** | Live Google, Gemini & Cron acceptance | **Awaiting external provider access** |
| **P1 (High)** | Privacy policy retention, deletion & operator disclosures | **Awaiting owner decision** |
| **P2 (Medium)** | Edge/WAF rate limiting for remaining 4 areas | **Awaiting owner decision** |
| **Closed** | Bounded JSON parsing (16 routes / 18 sites), Mentor Postgres cooldown, Security headers, `.env.example`, retired integration documentation, Cron `CRON_SECRET` fallback, Root artifact cleanup (`0)`, `typeof` | **Fixed and tested** |

---

## 10. Backup Workflow Activation Review (2026-12-17)

**Status: HOLD — GitHub Actions acceptance pending.**

- Reviewed .github/workflows/production-backup.yml, scripts/backup-crypto.mjs, docs/BACKUP_RESTORE_DRILL_RESULTS.md, and docs/PRODUCTION_READINESS_AUDIT.md.
- Fixed the invalid direct secrets reference in the optional failure-alert if condition. The condition now reads a boolean environment value.
- Pinned checkout, setup-node, and upload-artifact to full commit SHAs; disabled persisted checkout credentials; and set restrictive permissions on the temporary backup directory.
- Encryption and decrypt-round-trip checksum verification are present. Invalid headers, truncated files, and GCM authentication failures are rejected by the crypto script. The existing local test file covers corrupted data and wrong keys, but was not run during this review.
- Artifact configuration includes only encrypted dumps and checksum sidecars with 14-day retention. Plaintext dump files are removed by an exit trap. The runner cleanup removes the temporary directory; it does not guarantee forensic secure erasure.
- The workflow cannot prove the database URL uses a least-privilege role. Owner must create and verify the backup role and grants.
- GitHub secret names and presence are unverified, and no workflow_dispatch execution, uploaded artifact, or CI artifact restore was observed. Do not claim workflow acceptance until a real successful run and artifact review are recorded.
- Required owner setup: add NEON_BACKUP_DATABASE_URL and BACKUP_ENCRYPTION_KEY as repository Actions secrets, optionally add BACKUP_ALERT_WEBHOOK_URL, then run production-backup.yml through workflow_dispatch and inspect the encrypted dump and checksum artifact. Never paste secret values into chat.
- The isolated Neon restore result and branch br-morning-credit-axqnp7oc remain preserved; do not delete that branch before evidence review and owner approval.
- An independent private S3-compatible bucket remains a recommended second copy. Separate cloud-account ownership and recovery credentials from GitHub, keep client-side encryption keys outside the bucket provider, use runner write-only and recovery read-only credentials, block public access, and set/test lifecycle retention. The measured ~1.35 MB daily dump means ~19 MB for 14 copies before overhead; exact cost varies by provider, region, request charges, and egress. No infrastructure was added.
- **Follow-up CI acceptance attempt:** `gh` status, secret-name listing, workflow availability, and dispatch could not be checked because the local command runner failed to start (`helper_unknown_error: setup refresh had errors`); no GitHub Actions connector is available in this session. Secret presence, run URL/result, artifact upload, and workflow-artifact restore remain unverified. No secrets were read and no run was triggered.
- Per owner instruction, no alternate command runner or bypass was attempted after the approved runner failed. Keep CI acceptance and release status at HOLD.
- **Owner prerequisites:** Generate a key with at least 32 bytes of cryptographic entropy, independently from GitHub/storage credentials. Verify the database URL belongs to a dedicated backup role with only the read grants required for `pg_dump`; do not use application-administration credentials. Configure repository Actions secrets without sharing their values, publish the reviewed workflow, dispatch it, verify the encrypted-only artifact, then restore that artifact into an isolated Neon branch/database and query it.
- Keep the release on HOLD until every acceptance criterion is evidenced. Preserve `br-morning-credit-axqnp7oc` until evidence review and owner cleanup approval.

---

## Release Recommendation: **HOLD**

Local code quality, build, dependency audit, and all 421 automated tests (`393` local + `28` offline) pass, and confirmed code/config defects are resolved. However, production release **must remain on HOLD** until Vercel configuration, Neon backup/branch protection, live external integration acceptance, and privacy-policy owner decisions are verified.
