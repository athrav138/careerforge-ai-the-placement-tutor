# Authentication and Security Audit

**Date:** 2026-12-04  
**Phase:** A — static source review  
**Boundary:** No live Neon Auth request or authenticated browser test was performed.

## Authentication architecture observed

- `src/proxy.ts` delegates `/dashboard/:path*` and `/onboarding` protection to Neon Auth middleware.
- `src/lib/auth-server.ts` creates the Neon Auth server client from `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET`, requires a 32-character minimum cookie secret, obtains sessions server-side, and maps verified Auth identity to application `User` and `StudentProfile` records.
- Existing email accounts are linked only after the provider asserts verified email; a conflicting existing Auth identity is rejected. New identities trigger application user/profile creation. This is source behavior, not a verified provider/session lifecycle.
- 74 of 75 API handlers reference `getCurrentUser`; `/api/auth/[...path]` is the provider handler. Ownership checks for every identifier-bearing handler still require detailed review.
- `.env.example` documents names for database, Auth, Gemini, GitHub token encryption, and optional integration configuration. This audit read names only, not values.

## Security issues / evidence gaps

1. Existing dependency audit documents report unresolved transitive Better Auth/Zod advisory versions and peer conflicts. No advisory refresh or package change was performed in Phase A.
2. Session cookie attributes/rotation/continuity, logout invalidation, provider configuration, CSRF behavior, rate limits, and cross-student data isolation have not been verified against live Auth.
3. Route-level authorization must be tested for every object ID; route-count grep is not proof of tenant isolation.
4. Resume upload size is checked after multipart parsing; content signatures and decompressed/parser resource bounds were not evidenced in the sampled code.
5. CI includes a Neon branch creation/deletion workflow on qualifying pull request events. No workflow was triggered; require explicit operational review before relying on it.

## Decision

Keep current Neon Auth provider and configuration unchanged during Phase A. Authenticated flows and dependency remediation remain release blockers. Do not infer that a provider-side feature is enabled or disabled from application source. See the broader [production security audit](PRODUCTION_SECURITY_AUDIT.md) and existing [Neon Auth compatibility report](NEON_AUTH_SDK_MIGRATION_COMPATIBILITY.md).
