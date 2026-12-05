# Production Release Checklist

Use this as a gate list. “Reported” means an existing repository report says it passed; it is not a current pass until rerun and attached to the release candidate.

## Current status (2026-12-04)

- [x] Public/account main landmarks and informational-page heading order checked by browser tests.
- [x] Synthetic dashboard layout/empty state checked at eight viewport widths; synthetic only.
- [x] `npx next build`: compilation, TypeScript phase, and 84 static pages passed using the existing Prisma Client.
- [x] Offline API/browser suite: 28/28 passed after the fresh build.
- [ ] Production dependency advisories and peer conflicts resolved with vendor-supported packages.
- [ ] ResumeAnalysis historical migration state/data recovery established; forward repair proven for each state.
- [ ] Prisma Client generation and complete `npm run build` pass on the final snapshot without Windows file-lock workarounds.
- [ ] Current TypeScript, ESLint, Prisma validation, local and offline API/browser suites pass; exact outputs attached.
- [ ] Disposable PostgreSQL tests cover empty/populated migrations and intentional rollback failures.
- [ ] Isolated Neon development target and non-production identity verified authoritatively; restorable backup recorded.
- [ ] Authenticated browser flows pass: signup/login/logout/session continuity/protected routes/cross-student access.
- [ ] Each student module is checked against persisted data and failure/empty states.
- [ ] Gemini, GitHub, and LinkedIn integrations have validated timeout, failure, rate-limit, and safe fallback behavior.
- [ ] Resume upload has pre-parse request limits, content validation, parser resource bounds, and private storage controls.
- [ ] Production/preview Vercel settings, secret names, database separation, monitoring, and rollback are reviewed.
- [ ] `/dashboard-fixture` is impossible to enable in production.
- [ ] CI Neon branch creation/deletion automation has explicit approval and verified project scope.
- [ ] Any migration, data import, staging deployment, or production deployment has separate exact-operation approval.

## Decision

**PRODUCTION RELEASE BLOCKED.** No item is marked passed based only on route existence or historical test summaries. See [master report](PRODUCTION_READINESS_MASTER_REPORT.md) for evidence and blockers.
