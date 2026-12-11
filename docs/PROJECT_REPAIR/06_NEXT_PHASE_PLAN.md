# Next Phase Plan

**Updated:** 10 December 2026
**Release status:** NOT READY

## Phase 3 status

- **3A route/source audit:** Complete for the current 78 API handler files. All 18 heuristic ownership alerts have individual source-based dispositions.
- **3B two-account runtime isolation:** Blocked. No verified isolated Neon/Auth target and dedicated test accounts are available; zero tests were run.
- **3C backend repairs:** No authorization bypass was confirmed, so no route change was justified. Existing backend/API consistency issues remain for targeted review.
- **Phase 3 overall:** PASS WITH LIMITATIONS, not runtime authorization certification.

### Phase 3D runtime gate update

**Status: BLOCKED; stopped before any database/Auth connection.** `.env.integration.local` hosts match the repository's pinned candidate endpoint, but a local URL/runner guard does not independently prove its current Neon project/branch identity. Existing project documentation conflicts on whether the candidate is verified, and prior diagnostics recorded `28P01`. The production `.env` was identified by host and not used. No dedicated Account A/B credentials are configured; integration tests can generate temporary identities only after the target is safe. See [07_RUNTIME_AUTHORIZATION_VERIFICATION.md](07_RUNTIME_AUTHORIZATION_VERIFICATION.md).

## Phase 4 gate: authentication review

Do not begin provider lifecycle tests until Phase 3D's target identity and account prerequisites are independently resolved and runtime isolation tests can run safely. The Phase 4 scope should then review the existing Neon Auth implementation only:

1. Session verification and error distinction in `src/lib/auth-server.ts`.
2. Registration, email verification, login, logout, refresh, expiry, and account linking.
3. `/api/auth/[...path]`, `/api/auth/me`, proxy protection for dashboard and onboarding, and callback redirect allowlists.
4. Cookie attributes, secret requirements, cache behavior, CSRF protections, and unavailable-provider behavior.
5. Account creation/profile synchronization and duplicate/unverified-email races.

Do not change providers or upgrade authentication dependencies during this phase without a separate compatibility review.

## Required before runtime testing

- Independently confirm the existing target's Neon project and branch identity and that it is isolated from production.
- Confirm the target has a recoverable backup and approved test-data cleanup procedure.
- Use dedicated, non-production test accounts; do not use real student records.
- Keep production `.env` out of test runners and preserve the environment guard.
- If those prerequisites remain unavailable, keep runtime integration items blocked and continue only with local static/unit work.

## Later sequence

1. Phase 4 Neon Auth review and runtime lifecycle tests after the isolation gate.
2. Phase 5 database compatibility and data-integrity review, beginning read-only only after identity/recovery are established.
3. Core student workflows and module-by-module frontend/backend/persistence verification.
4. Security/performance review and full test/build verification, including Prisma generation when the DLL lock is cleared safely.
5. GitHub branch and deployment review; no cleanup, push, or deployment until exact targets are reviewed and separately authorized.
