# CareerForge AI — Production Release Acceptance Record

Release validation for the Career Portfolio + Job Matching release (Phases 12–14), executed against production.

- **Production:** https://careerforge-ai-the-placement-tutor.vercel.app/
- **Neon project:** `frosty-star-74114153`, branch `br-wild-violet-axlka2p6` (`production`), database `neondb`
- **Repository:** `athrav138/careerforge-ai-the-placement-tutor`

## Commits

| Commit | Content |
|---|---|
| `0e14a4ebdce0ccb7253db341935fa5f979aaec0c` | Phase 11 integration review fixes (5 defects: JOB actions hidden in `getActionCenter`, `safeActionHref` fallback losing module destinations, `getOpportunityDetail` misleading 404, `saveOpportunity` P2002 race, missing portfolio/job sections in data export + PDF) |
| `95a6084b21742221187373e48fb7d45725cfb297` | Phase 13 fix: Remotive provider emitted numeric `id` → normalization silently dropped all 13 listings. Fix extracted pure normalization into `src/lib/job-provider-fields.ts` (`normalizeRemotiveJob`/`normalizeArbeitnowJob`), coercing numeric ids. Regression test added. **Current production baseline.** |

## Phase 12 — Production Migration Reconciliation: PASSED

All gates A–K passed under owner approval.

- **Ledger:** 18 rows before (16 applied + 2 rolled-back, preserved) → 31 rows after (29 applied + 2 rolled-back, 0 failed/in-flight).
- **13 pending migrations found** (not 3): 10 "history-only" migrations whose schema effects were already live — reconciled via documented `prisma migrate resolve --applied` path — plus archive, portfolio, and job-matching migrations applied via `prisma migrate deploy` on `DATABASE_URL_UNPOOLED`.
- **Phase 4 checksum:** live ledger `ba38ef…` vs repo `f53295…` accepted only through the narrow `APPLIED_CHECKSUM_ALLOWLIST` in `scripts/migration-preflight.mjs`; no history or checksums altered.
- **Data preservation:** all 33 legacy records archived — `_RemovedModule_JobOpportunityArchive`=5, `JobRecommendationArchive`=20, `JobApplicationArchive`=0, `NotificationArchive`=8; 4 source tables dropped.
- **New schema verified:** `JobListing`, `OpportunityApplication` (unique `studentProfileId+jobListingId`), `PortfolioProject`, `PortfolioSkill`, `StudentProfile.professionalHeadline`/`professionalSummary`.
- **Backup/recovery:** fresh pre-migration dump `careerforge-ai-backups/phase12-20261211/neondb-pre-phase12.dump` (SHA-256 `54cff9e6…`); restore drill on scratch PostgreSQL 18.6 — 53 public tables, counts matched live. Caveat: `neon_auth` schema and Neon-proprietary parameters are not covered by local restore; Neon PITR/snapshot `before-neon-auth-app-integration-2026-10-18` remains the additional safety net.
- **Preflight:** 29/29 applied, 0 pending, 0 blockers (only the documented Phase 4 allowlist warning).

## Phase 13 — Authenticated Production Acceptance: PASSED

Two dedicated test accounts created via real production signup (`phase13-a/b-…@example.com`). Email verification was completed by setting `emailVerified` on those two auth rows only (OTP is hashed; no real inbox). Credentials never logged; all test data deleted afterward.

| Area | Result |
|---|---|
| Auth/session, unauthenticated rejection (all APIs 401, dashboard 307) | PASS |
| Career Portfolio — load, headline/summary, project CRUD, validation, persistence, ownership 404s | PASS |
| Job sync — Remotive 13 + Arbeitnow ~292 upserted, source attribution, real application URLs | PASS (after `95a6084` fix) |
| Job list/detail — `schemaReady`, filters/sort, honest `matchPercentage:0` empty-profile state | PASS |
| Match scoring — declared JS/React/TS matched as `declaredUnverified`, `evidenceBacked` distinction correct, improvements generated | PASS |
| Save + tracker — APPLIED stage, `appliedAt`/notes/deadline persisted, duplicate POST returns same row | PASS |
| Tracker ownership + stage validation | PASS |
| Action Center — JOB action live with correct destination | PASS |
| Data export — PDF 200 containing portfolio + job/application sections, account-scoped | PASS |
| Runtime errors — no 5xx across ~30 requests | PASS |

Local validation at fix time: 265/265 tests (`npm run test:local`), `tsc --noEmit` clean, ESLint clean, `next build` 84 routes OK.

## Phase 14 — UI, Browser & Remaining Acceptance: PASSED (with caveats)

Driven via `playwright-core` against production with session cookies; screenshots at desktop 1280×800, tablet, mobile 390×844.

| Area | Result |
|---|---|
| Desktop / Tablet / Mobile UI — dashboard, portfolio, jobs, job detail, placement-preparation; all HTTP 200, 0 console errors, no persistent horizontal overflow | PASS |
| Portfolio interactions | PASS |
| Job discovery & detail, application tracker, Career Action Center | PASS |
| Assessed-skill matching — real TECHNICAL/EASY assessment (4 questions, 100%, COMPLETED) → `weak-skills/analyze` rebuilt `SkillPerformance` for python/sql/data structures → reflected in `/api/aptitude/summary`; declared-vs-assessed flag path verified | PASS (see caveat 3) |
| Evidence-backed matching — portfolio project with `skillsDemonstrated:[javascript,react]` moved "Full-Stack Developer" match 12%→22%, `declaredUnverified`→`evidenceBacked`, verification prompts removed | PASS |
| Subsequent job sync (post-cooldown) — Remotive 13/13 + Arbeitnow 300 fetched/293 upserted, 11 expired (unseen only); DB confirmed 293 ACTIVE + 11 EXPIRED (Arbeitnow), 13 ACTIVE (Remotive); idempotent upserts | PASS |
| Test-account cleanup — both accounts deleted (app `User` cascade verified → all owned rows 0; `neon_auth.user` deleted; sign-in → 401). 6 unrelated pre-existing orphan assessment rows preserved | PASS |
| Real email verification | PARTIAL — see caveat 1 |
| Production diagnostics (Vercel logs) | NOT INSPECTED — see caveat 2 |

## Outstanding caveats (open items, not passed)

1. **Email delivery / real OTP verification — UNVERIFIED.** Neon Auth uses OTP (`email_verification_method: "otp"`, `require_email_verification: true`) with the shared sender `auth@mail.myneon.app`. Verified live: `send-verification-otp` → 200, invalid OTP → 400 `INVALID_OTP`, resend rate limiting engages (~8 requests then 429). Actual email delivery and successful OTP verification were not tested — test accounts used undeliverable `@example.com` addresses. Requires a real mailbox.
2. **Vercel runtime log inspection — NOT INSPECTED.** No log access; absence of observed 5xx is response-level evidence only, not a substitute for runtime monitoring.
3. **Assessment-backed matching on a live listing — UNTESTED.** No production listing tags the assessed skills (python, sql, data structures, etc. across all 305 listings' required+preferred skills). The evidence-backed scoring mechanism itself was demonstrated via portfolio evidence; the assessed-evidence path is verified up to `SkillPerformance` but cannot intersect a real listing with current provider tags.

## Status

**Production release: complete and accepted** (based on execution reports). Migration reconciliation, authenticated functionality, responsive UI, and evidence-backed matching all validated end-to-end. The three caveats above remain open and should stay visible in the release record.
