# Production Security Audit

**Date:** 2026-12-04  
**Scope:** Static source, lockfile/installed dependency graph, route inventory, configuration, existing security audit, and local tests. No external service or account was contacted. This is not a penetration test or managed Neon Auth configuration review.

## Executive status

**Production security: NOT READY / HIGH findings remain.** The current dependency tree retains vulnerable Better Auth and Zod versions through Neon Auth packages, with invalid peer relationships. Exploitability of Better Auth advisories depends on managed Auth configuration not visible in this repository. API validation/rate limits, upload resource bounds, and live object-level authorization remain incomplete or unverified.

## Authentication and authorization

- Neon Managed Auth SDK is created server-side in `src/lib/auth-server.ts`; cookies use `NEON_AUTH_COOKIE_SECRET` with a 32-character minimum. Auth API routes forward provider handlers; `src/proxy.ts` protects dashboard and onboarding paths.
- `getCurrentUser()` resolves provider identity and then queries the corresponding application `User` by Neon identity. Existing email links require verified email. Best-effort identity sync logs a warning and does not invalidate the provider session.
- Static scan found `getCurrentUser()` in all 75 API route handlers. Sampled data routes use resolved `studentProfileId`; action center, assessment, project, application, roadmap and notification handlers have profile-bound lookups/comparisons in source.
- **NOT VERIFIED:** session persistence/expiry, cookie attributes at deployment, all object-ID authorization branches, account linking under concurrency, CSRF behavior for state-changing APIs, and cross-student access with real sessions. Route-wide grep is not authorization proof.
- Auth middleware only covers dashboard and onboarding URLs; API authorization relies on each handler. Preserve this per-route enforcement.

## Dependency findings

The installed production dependency tree includes:

- `@neondatabase/auth@0.6.0-beta` and `@neondatabase/auth-ui@0.4.0-beta`;
- `better-auth@1.7.6` / `@better-auth/core@1.7.6`;
- `zod@4.5.4`.

`npm.cmd ls @neondatabase/auth @neondatabase/auth-ui better-auth @better-auth/core zod --all` exited **1 (`ELSPROBLEMS`)**. It reports `@better-auth/api-key@1.7.10` requiring Better Auth `^1.7.10` while Neon provides 1.7.6, and its expected `better-call@1.4.2` conflicts with installed 2.0.2.

The prior `docs/DEPENDENCY_SECURITY_AUDIT.md` records the advisory mapping and reviewed fixed-version floors: Better Auth advisories GHSA-965c-763c-88jm and GHSA-r4xp-prcw-77qf have fixed 1.7.7; Zod GHSA-mrhx-c7xc-m3w5 has fixed 4.6.6. These package versions remain below those recorded fixes. The Better Auth findings have feature/configuration prerequisites (Magic Link/OAuth state or OAuth Proxy); managed Neon Auth configuration and server version were not inspected, so exploitability is **unclassified**, not assumed present or absent. Zod remains in the production graph through auth dependencies; application-owned Zod parsing is not apparent in source.

Do not apply forced overrides or `npm audit fix --force`: Better Auth coordinates internal package versions, and current Neon dependency pins/peer conflicts make a partial override unsupported. Request a Neon-supported patched SDK/Auth UI release, confirm hosted Auth version and enabled features with the project owner, then rerun production-only and full dependency audit plus auth regression coverage. Advisory references: [Better Auth critical](https://github.com/better-auth/better-auth/security/advisories/GHSA-965c-763c-88jm), [Better Auth high](https://github.com/better-auth/better-auth/security/advisories/GHSA-r4xp-prcw-77qf), [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).

## API and data handling

### High: inconsistent runtime validation/body limits

Several routes parse/cast JSON without a shared runtime schema. Resume upload authenticates and then parses `formData()` before enforcing 5 MiB, infers PDF/DOCX by MIME or filename, and passes content to parsers without inspected decompression/page/resource bounds. The size check does not cap multipart parsing itself. Add route-specific bounds, content signature validation, parser limits, and malformed-file tests before release.

### Medium: rate limits and quota controls not evident

No shared application per-user rate limiter was found for expensive analysis, Gemini, GitHub sync, and refresh routes. Provider limits may exist outside the repository but were not reviewed. Establish quotas/idempotency and abuse monitoring with the chosen deployment/provider before public release.

### Medium: external provider deadlines / partial failures

Gemini interview/mentor calls use 30-second timeouts and validate response shapes/ranges. GitHub API helper has no timeout; sync expands up to 100 repos with unbounded `Promise.all`. Per-repository language/README errors turn into empty data, obscuring partial failures. No request was sent. Add bounded concurrency/deadlines and explicit partial-sync reporting in a separately scoped reliability fix.

### Privacy and logging

- Resume extracted text is stored in Prisma; retention/deletion and user export requirements are not defined by code reviewed here.
- GitHub tokens are encrypted with a configured server key; rotation/backup continuity must preserve decryptability.
- Some handlers log caught provider/operation errors. Review provider error bodies and uploaded content for secret/PII leakage before broad production logging.
- Development Prisma logs queries; production is configured for errors only.
- `next.config.mjs` does not declare security headers. Deployment-level CSP, HSTS, frame, referrer and permissions policy settings are unknown.
- No verified health/alerting, restore or deployment rollback control was found in repository configuration.

## Test/verification constraints

- Offline Playwright runner overrides DB/Auth targets with unreachable `127.0.0.1:9` endpoints and local-only secrets; test process source shows it does not intentionally use `.env` endpoints. Full test run is reported separately.
- Playwright config has guarded integration IDs and a known production endpoint marker, but the development branch still must be verified in Neon Console. Do not rely on config constants as proof of current provider state.
- No credential values were read into this report; no external request, database connection, deployment, or account-setting change was made.

## Priority remediation

1. **Critical/High:** obtain supported patched Neon Auth/Auth UI dependency line; verify hosted Auth version and the advisory-triggering features/state settings; rerun audits and authenticated security tests.
2. **High:** add bounded resume upload/parsing and strict runtime input limits.
3. **High:** complete object-level authorization E2E with separate student accounts in an approved isolated branch.
4. **Medium:** provider rate limits, GitHub concurrency/timeouts/partial results, and sensitive log review.
5. **Medium:** verify deployment security headers, secret validation, monitoring, backup/restore, and rollback operational controls.
