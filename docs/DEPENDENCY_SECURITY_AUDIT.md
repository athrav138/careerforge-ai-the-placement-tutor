# Dependency security audit

**Audit date:** 2026-12-03
**Scope:** Active `main` worktree after the controlled `npm ci`; package manifest, lockfile, installed dependency graph, npm advisory results, and application imports.
**Disposition:** Development-only findings remediated in the lockfile; production Auth/Zod findings remain unresolved pending Neon-compatible releases and managed Auth configuration review.

## Current status

| Area | Status |
| --- | --- |
| Development dependency remediation | **Complete**; patched and regression-tested. |
| Production dependency remediation | **Blocked by upstream Neon package constraints**; no vendor-supported path identified. |
| Better Auth exploitability | **Unclassified**; pending managed Neon Auth configuration review. |
| Peer dependency consistency | **Unresolved**; `npm ls` reports `ELSPROBLEMS` under `legacy-peer-deps=true`. |
| Further dependency changes | **On hold** pending vendor-supported remediation. |

## Executive summary

The initial audit reported 14 affected package entries, representing **8 unique GitHub advisories**. After the focused development dependency remediation below, the full audit reports five affected production-graph entries; no development-only advisories remain. The five entries overlap across Better Auth, Neon Auth, and Zod and represent four distinct advisory IDs.

| Dependency tree | Critical | High | Moderate | Low | Affected entries |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial full tree | 2 | 3 | 8 | 1 | 14 |
| Current full tree after dev fixes | 1 | 3 | 0 | 1 | 5 |
| Current production only (`npm audit --omit=dev`) | 1 | 3 | 0 | 1 | 5 |

One critical entry remains in the production dependency graph through Better Auth. Its advisory is conditional on server-side Better Auth features/configuration that this repository does not fully control or establish. The initial critical `cross-spawn` finding was development-only and applied to Windows batch-file spawning with crafted untrusted arguments; it is now fixed in the lockfile.

## Audit inputs and reproducibility

Commands used:

```powershell
npm audit --json
npm audit --omit=dev --json
npm ls @neondatabase/auth @neondatabase/auth-ui better-auth @better-auth/drizzle-adapter zod cross-spawn minimatch postcss-selector-parser @typescript-eslint/eslint-plugin @typescript-eslint/parser typescript-eslint --all
npm explain better-auth zod @better-auth/drizzle-adapter cross-spawn minimatch postcss-selector-parser @typescript-eslint/eslint-plugin @typescript-eslint/parser
npm audit fix --dry-run --json
npm view @neondatabase/auth@latest version dependencies --json
npm view @neondatabase/auth-ui@latest version dependencies --json
```

The registry audit was run against the active lockfile. An initial sandboxed request could not reach the npm advisory endpoint; the read-only query succeeded with network access. The dry run did not alter the active install, package manifest, or lockfile. Installed vulnerable package versions were unchanged after the dry run.

## Finding details

| Advisory | Initially audited package(s) and path | Scope | Affected behavior and applicability | Fixed version / disposition |
| --- | --- | --- | --- | --- |
| [GHSA-r4xp-prcw-77qf](https://github.com/advisories/GHSA-r4xp-prcw-77qf) | `better-auth@1.7.6`, duplicated under `@neondatabase/auth@0.6.0-beta` and `@neondatabase/auth-ui@0.4.0-beta` | Production dependency graph; High advisory also contributes to the Critical Better Auth npm entry | Requires Better Auth's OAuth Proxy plugin and particular proxy secret, cookie-state, and implicit-linking settings. The app source calls Neon Auth SDK APIs and contains no local Better Auth server/plugin configuration. Neon Managed Auth server configuration was not inspected, so reachability is unresolved. | Better Auth `1.7.7+`. Current Neon packages pin `1.7.6`; no supported patched Neon package was found. |
| [GHSA-965c-763c-88jm](https://github.com/advisories/GHSA-965c-763c-88jm) | Same `better-auth@1.7.6` copies | Production dependency graph; **Critical** | Requires the Magic Link plugin, a social or Generic OAuth provider, and affected OAuth-state/token-storage settings. The app does use Google social sign-in, but no Magic Link feature/configuration appears in `src/`. Password reset is implemented through Neon Auth's reset-password API and is not evidence that Magic Link is enabled. The managed Neon Auth service configuration remains unknown. | Better Auth `1.7.7+`. Do not infer exploitability or safety until the managed Auth feature and state-storage settings are verified. |
| [GHSA-44jh-23m7-hpcf](https://github.com/advisories/GHSA-44jh-23m7-hpcf) | `@better-auth/drizzle-adapter@1.7.6`, nested under the Better Auth copies | Production dependency graph; Low | Applies when database-backed rate limiting stores records in PostgreSQL through this adapter and rate limiting is enabled. The app does not configure a local Drizzle adapter; the managed Auth service's storage/rate-limit configuration is not visible here. | Adapter and Better Auth `1.7.7+`; current Neon SDK pins are still `1.7.6`. |
| [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) | `zod@4.5.4`, required by Neon Auth packages and Better Auth | Production and development graph; High | An unconstrained, attacker-controlled invalid array can cause excessive validation-issue allocation and memory exhaustion. Application source has no direct Zod import; production inclusion is through the Neon Auth/Better Auth dependency graph. Actual schema/input reachability within the SDK or managed service is not established by this repository review. | Zod `4.6.6+`; npm metadata reports current latest `4.6.7`. Neon Auth and Auth UI currently pin `4.5.4`, so overriding that exact dependency is unsupported without SDK-owner guidance and regression testing. |
| [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) | Initially `cross-spawn@7.0.6` from `eslint@9.39.5`; now `7.1.2` | Development only; **Critical**, remediated | On Windows, command injection requires `cross-spawn` to launch a batch file and receive crafted untrusted arguments. The package is in ESLint's dev dependency path; no app, test, or script source directly imports it. | Patched in `7.1.0+`; lockfile now resolves `7.1.2` within the existing consumer range. |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249), [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | Initially `minimatch@10.2.6` under `@typescript-eslint/typescript-estree@8.71.2`; now `minimatch@11.0.10` under `typescript-eslint@8.74.0` | Development only; Moderate, remediated | The first advisory concerns attacker-controlled glob preprocessing that can amplify CPU/memory use; the second concerns `minimatch.escape()` producing patterns that do not always match literal input. The other root `minimatch@3.1.5` is outside these advisory ranges. | Fixed in `11.0.8+`; updated through the TypeScript ESLint dependency tree. |
| [GHSA-rj75-hqrm-r3gf](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) | Initially `postcss-selector-parser@6.1.4`; now `6.1.6` via Tailwind/PostCSS | Development/build only; Moderate, remediated | Pathological flat selectors can trigger quadratic CPU work. Project CSS is parsed during builds; no request-time path parsing attacker-supplied selectors was found. | Patched in `6.1.5+`; lockfile now resolves `6.1.6` within existing consumer ranges. |

The `@neondatabase/auth`, `@neondatabase/auth-ui`, Better Auth, and `@better-auth/drizzle-adapter` npm entries overlap on Better Auth advisories. The TypeScript ESLint package entries overlap on the two `minimatch` advisories. This overlap explains why npm reports 14 affected package entries but there are 8 distinct advisory IDs.

## Runtime versus development exposure

`npm audit --omit=dev --json` still reports five entries: `better-auth`, `@neondatabase/auth`, `@neondatabase/auth-ui`, `zod`, and `@better-auth/drizzle-adapter`. That is one Critical, three High, and one Low package entry. The managed auth application path is present in this project (`src/lib/auth-server.ts`, `src/lib/auth.ts`, `src/app/api/auth/[...path]/route.ts`, and `src/app/login/`), but those app-facing SDK calls do not establish whether the affected server plugins/settings are enabled in Neon.

The development-only entries are `cross-spawn`, `minimatch`/TypeScript ESLint and `postcss-selector-parser`. They affect developer/build tooling rather than the production application dependency graph. Their exploit prerequisites still matter on developer machines and CI, especially when untrusted input can reach the affected tool.

## Neon Auth dependency constraints

Registry metadata read during this audit reported:

- Latest `@neondatabase/auth`: `0.7.0-beta`; it still pins `better-auth@1.7.6` and `zod@4.5.4`.
- Latest `@neondatabase/auth-ui`: `0.4.0-beta`; it also pins `better-auth@1.7.6` and `zod@4.5.4`.
- Latest Better Auth: `1.7.29`; latest Zod: `4.6.7`.

The application's declared `@neondatabase/auth` range is `^0.6.0-beta`; moving to `0.7.0-beta` would require changing the package manifest and would not correct these pins. Updating Better Auth and Zod through overrides would cross exact Neon SDK dependency versions. Better Auth also ships coordinated `@better-auth/*` packages, and the current auth UI tree already reports an invalid Better Auth API-key peer (`@better-auth/api-key@1.7.10` expects Better Auth `^1.7.10` while the tree has `1.7.6`) and an invalid `better-call` version. A partial override would risk an unsupported package combination.

**Conclusion:** a supported, non-breaking correction for the production Auth findings is not established by current Neon package releases. The production remediation is blocked by upstream Neon package constraints. Better Auth exploitability remains unclassified until the managed Auth configuration is reviewed. Keep dependency changes on hold; monitor Neon Auth and Auth UI releases for patched Better Auth and Zod pins, then verify the managed Auth service version and configuration. Do not force dependency overrides without Neon support and full authentication regression coverage.

## Development dependency remediation applied

The following focused lockfile-only update was applied without changing `package.json`:

- `cross-spawn` `7.0.6` → `7.1.2`;
- the TypeScript ESLint family `8.71.2` → `8.74.0`, with nested `minimatch` `10.2.6` → `11.0.10`;
- `postcss-selector-parser` `6.1.4` → `6.1.6`.

These updates resolve the development-only advisories within existing consumer ranges. `npm ci` completed from the updated lockfile and ran Prisma Client generation. `npm audit` and `npm audit --omit=dev` now both report the same five production entries: one critical, three high, and one low. No Zod or Better Auth versions were changed.

`npm ls` confirms the updated tool versions but exits with `ELSPROBLEMS` because the pre-existing Auth UI dependency tree has peer mismatches: `@better-auth/api-key@1.7.10` expects Better Auth `^1.7.10` while Neon pins `1.7.6`, and that package expects `better-call@1.4.2` while the installed nested version is `2.0.2`. These constraints reinforce that a partial Better Auth override is unsafe.

## Recommended priority

1. Verify with the Neon project owner/provider whether OAuth Proxy or Magic Link is enabled, how OAuth state is stored, and which Better Auth server version the managed service runs. Because the app has Google sign-in, treat Magic Link configuration as the key unresolved prerequisite.
2. Request a patched Neon Auth/Auth UI dependency line. Do not assume upgrading the app's SDK to the latest beta fixes the findings; the latest published SDK metadata still pins the affected versions.
3. Keep the development lockfile fixes and monitor for a supported Neon Auth/Auth UI release with patched Better Auth and Zod pins.
4. Re-run full and production-only npm audits after any provider-side or package remediation. Do not use `npm audit fix --force`.

## Audit integrity

- `npm audit fix --dry-run` was used to identify candidate updates; no blanket `npm audit fix` was applied.
- Only the lockfile entries for development tooling were updated. `package.json`, Neon Auth, Better Auth, and Zod versions remain unchanged.
- `npm ci` completed from the updated lockfile; no production dependency was upgraded.
- The subsequent read-only Neon compatibility investigation did not change application code or dependencies. This document records the current stop status; no managed Auth settings were accessed or changed.
- No database, provider, account, or deployment action was performed.
- Preexisting Git changes and worktrees were preserved.
