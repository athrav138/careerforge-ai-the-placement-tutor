# Neon Auth Dependency Security Remediation

**Review date:** 2026-12-04  
**Scope:** Current manifest, lockfile, installed tree, source imports, prior audit, and primary vendor/advisory materials. No package was changed.

## Decision

**HIGH / CRITICAL production dependency findings remain unresolved. Production release is blocked pending a supported SDK migration or patched compatible dependency tree and authentication regression verification.** This audit does not establish exploitability of provider-managed server configuration. Current source uses the Neon Auth SDK directly, so the dependency tree is part of the application runtime.

## Exact dependency path and versions

The direct production dependency is `@neondatabase/auth@0.6.0-beta` (`package.json` range `^0.6.0-beta`). It directly installs `@neondatabase/auth-ui@0.4.0-beta`, Better Auth `1.7.6`, and Zod `4.5.4`. The UI package also pins Better Auth `1.7.6`, Zod `4.5.4`, and peer-pins `@neondatabase/auth@0.6.0-beta`.

Application imports are in `src/lib/auth.ts` (`@neondatabase/auth/next`) and `src/lib/auth-server.ts` (`@neondatabase/auth/next/server`). The tree is therefore not merely dev-only. The app directly calls Neon adapters, but no direct imports of `better-auth`, `zod`, or `better-call` were found.

Installed tree from the lockfile and `npm ls`:

- `@neondatabase/auth@0.6.0-beta` and `@neondatabase/auth-ui@0.4.0-beta`.
- `better-auth@1.7.6` (copies under auth and auth-ui), with coordinated `@better-auth/*@1.7.6` packages.
- `@better-auth/api-key@1.7.10` nested below `@daveyplate/better-auth-ui@3.4.0`.
- `zod@4.5.4` shared across the tree.
- `better-call@1.4.0` for Better Auth and `better-call@2.0.2` under the UI package. `@better-auth/api-key@1.7.10` declares peer expectations `better-auth ^1.7.10` and `better-call 1.4.2`; installed peer versions are invalid. `npm ls ... --all` exits with `ELSPROBLEMS`.
- `.npmrc` enables `legacy-peer-deps=true`, allowing installation despite that peer mismatch.

## Advisory assessment

| Severity | Advisory / package | Installed | Fixed | Exposure and condition | Release status |
| --- | --- | --- | --- | --- | --- |
| CRITICAL | [GHSA-965c-763c-88jm](https://github.com/advisories/GHSA-965c-763c-88jm), Better Auth | `1.7.6` | `1.7.7` | Applies when Magic Link and a social/Generic OAuth provider are enabled with database-backed OAuth state and the affected token-storage configuration. The app source has Google sign-in; it does not configure a Magic Link plugin locally. Neon-managed server settings are not visible, so applicability is unresolved. | Unresolved; runtime dependency and authentication impact makes this a production blocker until verified/remediated. |
| HIGH | [GHSA-r4xp-prcw-77qf](https://github.com/better-auth/better-auth/security/advisories/GHSA-r4xp-prcw-77qf), Better Auth OAuth Proxy | `1.7.6` | `1.7.7` | Applies only with the OAuth Proxy plugin plus affected shared-secret, cookie-state, and implicit-linking settings. No local proxy plugin configuration was found; managed settings are unknown. | Unresolved applicability; provider verification and patched SDK path needed. |
| LOW | [GHSA-44jh-23m7-hpcf](https://github.com/advisories/GHSA-44jh-23m7-hpcf), Better Auth Drizzle adapter | `1.7.6` | `1.7.7` | The copy arrives transitively with Better Auth. Advisory concerns concurrent rate limit behavior using PostgreSQL-backed Drizzle rate-limit storage. No local Drizzle configuration exists; managed Auth configuration is unknown. | Unresolved provider-side applicability; included in remediation assessment. |
| HIGH | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), Zod | `4.5.4` | `4.6.6` | Excessive memory allocation can occur parsing oversized invalid arrays without adequate bounds. Zod is in the runtime tree through Neon Auth/Better Auth, but source has no direct Zod import; request reachability inside SDK/service code is unproven. | Unresolved, production dependency finding. |

These findings are conditionally exploitable where stated. The repository cannot establish Neon Managed Auth plugins, server version, OAuth state storage, rate-limit configuration, or SDK-internal validation reachability. The distinction is not evidence of safety.

## Supported remediation path review

The historical recommendation that the “latest `@neondatabase/auth` still pins vulnerable versions” is stale. Neon’s official `neon-js` README now marks `@neondatabase/auth` deprecated and directs users to `@neon/auth`; it also says the legacy auth UI subpaths were removed in favor of `@better-auth-ui/react`. Neon’s current `neon-pkgs` repository lists `@neon/auth` as its supported package line. This is a vendor-supported successor direction, but the rename/migration itself is a significant authentication SDK change, not a drop-in patch. It needs a source-level migration review, lockfile inspection, compatibility check against the app’s Next adapter and UI, and complete auth flows regression tests. No such migration was performed here.

The current tree offers no safe direct override: forcing Better Auth/Zod can break the coordinated `@better-auth/*` packages and conflicts with the exact pins and peer constraints observed above. `.npmrc` currently suppresses peer install failures rather than reconciling them. Do not add arbitrary overrides or treat `legacy-peer-deps` as resolution.

Recommended supported next step: prepare an isolated branch to evaluate Neon’s successor `@neon/auth` and its documented migration notes/package metadata, then test signup, password sign-in/reset, Google OAuth, session lookup, logout, middleware/API route behavior, and UI. Confirm patched Better Auth/Zod versions and peer consistency from the resulting lockfile. Ask Neon to confirm managed server version/configuration for the conditional Better Auth findings. Only then choose an upgrade with reviewed diffs. This report does not authorize that dependency change.

## Reconciliation with prior audit

`docs/DEPENDENCY_SECURITY_AUDIT.md` said no supported Neon package path was identified and described `@neondatabase/auth@0.7.0-beta` as the latest line. Official Neon material now calls the old package deprecated and names `@neon/auth` as successor. The earlier no-path conclusion should be considered superseded. The security findings themselves are still present in this checkout, and a secure compatibility result for the successor has **not** been verified.

## Status

- Findings fixed by local dependency changes: **none**.
- Supported SDK successor identified: **PASS**, migration compatibility not yet verified.
- Runtime dependency peer tree: **FAIL** (`npm ls` reports invalid peer versions).
- Neon-managed exploit prerequisites: **NOT VERIFIED**.
- Production release: **BLOCKED** pending supported migration/remediation and authenticated end-to-end tests.
- No package files, lockfile, `.npmrc`, or environment settings changed.
