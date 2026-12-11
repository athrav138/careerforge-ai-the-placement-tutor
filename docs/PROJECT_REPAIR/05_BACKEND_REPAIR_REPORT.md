# Phase 3 Backend Repair Report

**Date:** 10 December 2026
**Status:** PASS WITH LIMITATIONS — static audit complete; runtime authorization blocked

## Findings

- Reviewed the current inventory of 78 API route handler files.
- 77 call `getCurrentUser`; the remaining auth catch-all delegates to Neon Auth.
- Reviewed all 18 `scripts/audit-routes.mjs` findings individually: 16 are verified secure from their source execution path and 2 are false positives involving shared catalog data. No confirmed authorization vulnerability was found.
- No role-restricted/admin endpoints were identified. Student-facing APIs use session-derived identity; shared catalog routes return reference data.
- No authorization code change was warranted by source evidence; no vulnerability regression test was added.
- Current API inventory has no dedicated `/api/jobs*` or `/api/notifications*` route. Treat this as an application/module integration question for the later module audit, not as an authorization bypass.

## Files changed in this phase

- `docs/PROJECT_REPAIR/03_BACKEND_API_REPAIR.md`
- `docs/PROJECT_REPAIR/04_AUTHORIZATION_TEST_MATRIX.md`
- `docs/PROJECT_REPAIR/05_BACKEND_REPAIR_REPORT.md`
- `docs/PROJECT_REPAIR/06_NEXT_PHASE_PLAN.md`
- `docs/PROJECT_REPAIR/01_BUG_AND_DEFECT_REGISTER.md`

No API source file was changed during Phase 3. Earlier Phase 2 source change to `src/lib/project-guide-service.ts` is recorded separately in `02_FRONTEND_REPAIR.md`.

## Validation

| Command / inspection | Result |
|---|---|
| `node scripts/audit-routes.mjs` | Completed; 78 routes, 23 dynamic `[id]` route files analyzed, 18 heuristic alert lines |
| Auth helper inventory over `src/app/api/**/route.ts` | 77/78 use `getCurrentUser`; one Neon Auth catch-all |
| `npm test` | PASS; 222 local tests and 28 offline browser/API tests (250 total) |
| `npm run lint` | PASS |
| `npx tsc --noEmit --incremental false` | PASS |
| `npx prisma validate` | PASS; local schema only |
| `npx next build` | PASS; 82 static pages, no broad project tracing warning |
| `npm run build` | BLOCKED at Prisma generation by Windows engine DLL `EPERM`; not reported as a pass |
| Two-account integration tests | BLOCKED; 0 executed |

The tests and build ran locally/offline. None proves live Neon Auth, cross-account data isolation, PostgreSQL transactions, or provider behavior.

## Remaining risks

1. Two-account IDOR tests have not run; static owner checks are not runtime proof.
2. Some handlers return 403 for a foreign object while missing objects return 404, revealing existence to an authenticated caller who already knows an ID. No foreign record body is returned. Consider uniform 404 if API conventions permit.
3. Provider outage/error handling is not uniform across every route; several handlers depend on framework error conversion.
4. Jobs and notification API endpoints were not found in the current 78-route inventory; module behavior must be checked during the later module phase.
5. Production schema, database identity, integrations, and deployment are unverified.

No production data, database object, local commit, remote branch, or deployment was changed.
