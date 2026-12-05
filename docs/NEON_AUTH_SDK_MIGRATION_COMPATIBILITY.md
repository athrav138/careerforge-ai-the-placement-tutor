# Neon Auth SDK Migration Compatibility

**Status:** Investigation only; package files were not changed.  
**Local review date:** 2026-12-04  
**Decision:** **NOT VERIFIED; do not migrate the SDK or alter the dependency tree on this evidence.**

## Evidence boundary

The installed `node_modules` contains `@neondatabase/auth@0.6.0-beta` and `@neondatabase/auth-ui@0.4.0-beta`. It contains no `@neon/auth`, `@better-auth-ui/react`, successor package tarball, or successor migration guide. The repository documentation identifies `@neon/auth` as Neon’s successor direction, but does not document its API, cookie compatibility, peer ranges, or migration procedure. Per the task restriction, no registry lookup, web request, or other external API call was made. Accordingly, every proposed-implementation API and package-version claim below remains **NOT VERIFIED**.

The installed SDK's own `package.json` identifies the package repository as `neondatabase/neon-js`, pins Better Auth `1.7.6`, Zod `4.5.4`, and `@neondatabase/auth-ui@0.4.0-beta`, and declares a Next peer range `>=16.0.0`; the app has Next `16.4.6`. This only establishes the installed SDK's declared relationship. It does not establish support or compatibility of `@neon/auth`.

## Existing authentication architecture

- **Email login:** `src/app/login/actions.ts` validates inputs, calls `getNeonAuth().signIn.email`, then redirects to `/dashboard`.
- **Registration:** same server action module calls `getNeonAuth().signUp.email`; it then calls `getCurrentUser` and lazily syncs the identity into CareerForge's app database. The browser form calls this server action.
- **Google OAuth:** login and registration client forms call `authClient.signIn.social({ provider: "google", callbackURL: "/dashboard" })`.
- **Logout:** `clearSession` in `src/lib/auth.ts` calls browser `authClient.signOut`; sidebar/settings call this helper.
- **Session validation:** `getCurrentUser` in `src/lib/auth-server.ts` calls `getNeonAuth().getSession({ query: {} })`; `GET /api/auth/me` returns a safe user or 401 and marks verification outages 503. Client `getSession` fetches this endpoint with `credentials: include`, `cache: no-store`.
- **Cookies/configuration:** server SDK is initialized with `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET` (`>=32` characters) via SDK option `cookies.secret`. Source does not manually read/write auth cookies. Sign-in comments say the SDK writes the session cookie on the server action response. Exact cookie names, formats, signing, domain, and cross-SDK compatibility are not established by app code.
- **Auth handler:** `src/app/api/auth/[...path]/route.ts` forwards GET and POST to `getNeonAuth().handler()`.
- **Protected pages:** `src/proxy.ts` delegates to `getNeonAuth().middleware({ loginUrl: "/login" })` for `/dashboard/:path*` and `/onboarding`. APIs separately call `getCurrentUser` and check the student profile/ownership.
- **Identity/profile link:** `User.neonAuthUserId` is unique; `User.email` is unique. `syncNeonAuthUser` links an existing email only when the auth identity is verified, rejects conflicting links, or creates a `User` and `StudentProfile` together. App data uses Prisma. No Better Auth Prisma adapter is configured in this app source; the external managed Neon Auth server/database relationship is not visible locally.
- **Server rendering:** the Next App Router server adapter is used from `server-only` auth code and server actions. The client SDK is used in client forms and logout.

## Compatibility matrix

| Area | Existing implementation | Proposed `@neon/auth` implementation | Compatible? | Evidence |
| --- | --- | --- | --- | --- |
| Login | Server `signIn.email`; client social sign-in | No successor package or migration guide installed | **Unknown** | Existing calls and package exports locally inspected; successor API unavailable locally |
| Registration | Server `signUp.email`, then session lookup/profile sync | Unknown | **Unknown** | Existing action code; no proposed code |
| Logout | Client `signOut({})` | Unknown | **Unknown** | Existing helper only |
| Session cookies | SDK-created cookie; `cookies.secret` set by server factory; exact format is not inspected | Unknown cookie names/format/secret behavior | **Unknown; high risk** | Current code confirms SDK owns cookies, not cross-version continuity |
| Protected routes | Next SDK middleware in `src/proxy.ts` | Unknown export/path/options and Next 16 compatibility | **Unknown** | Existing app uses Next 16; proposed adapter missing |
| Server authentication | `createNeonAuth`, handler, `getSession` from `/next/server` | Unknown API and return/error shape | **Unknown** | Current package exports inspected; proposed package not installed |
| Client authentication | `createAuthClient` from `/next` | Unknown import paths, provider and method parity | **Unknown** | Current package exports inspected; proposed package absent |
| Password reset | `requestPasswordReset` and `resetPassword` server API | Unknown parity, token and redirect semantics | **Unknown** | Existing action code only |
| Prisma integration | Prisma stores CareerForge `User`/`StudentProfile`; external auth ID linked by `neonAuthUserId` | Unknown whether successor changes identity IDs or hosted-side session storage | **Unknown** | Local Prisma schema and sync code; no adapter configured |
| Student profile mapping | Verified email links existing `User`, or creates `User` + profile; profile ID gates app APIs | Mapping logic can remain if successor provides same stable verified identity contract; that contract is unverified | **Unknown** | Existing implementation and model constraints |
| TypeScript/runtime peers | Current SDK declares Next `>=16`; app Next 16.4.6 and React 19.3.1 | Successor versions/peer ranges unavailable locally | **Unknown** | Installed package JSON only |

## Dependency and advisory status

| Finding | Installed version/path | Required or patched version | Reachability / impact | Supported next step |
| --- | --- | --- | --- | --- |
| Better Auth GHSA-965c-763c-88jm (Critical) | `better-auth@1.7.6`, nested under Neon Auth and Auth UI | `1.7.7+` per existing local security review | Conditional on Magic Link + social/Generic OAuth and affected state/token storage. App has Google sign-in; managed Neon feature settings unknown. Runtime dependency. | Verify managed Auth configuration; use only a Neon-supported package line whose installed Better Auth tree is patched and coordinated. |
| Better Auth GHSA-r4xp-prcw-77qf (High) | `better-auth@1.7.6` | `1.7.7+` per existing local review | Conditional on OAuth Proxy and secret/cookie-state settings; not configured in app source; managed settings unknown. | Same; no direct override. |
| Drizzle rate-limit GHSA-44jh-23m7-hpcf (Low) | `@better-auth/drizzle-adapter@1.7.6` via Better Auth | `1.7.7+` per existing local review | Requires configured PostgreSQL Drizzle-backed rate limiting; app has no local Drizzle config; managed behavior unknown. | Verify managed server implementation; confirm fixed coordinated package line. |
| Zod GHSA-mrhx-c7xc-m3w5 (High) | `zod@4.5.4` through Neon Auth/Better Auth | `4.6.6+` per existing local security review | Runtime dependency. App source does not import Zod directly; SDK/service validation reachability is unknown. | Confirm the proposed SDK lock resolves patched Zod without unsupported override. |
| Auth UI peer mismatch (Medium) | `@better-auth/api-key@1.7.10` expects Better Auth `^1.7.10` and `better-call@1.4.2`; tree has BA `1.7.6` and nested better-call `2.0.2` | No supported compatible set established locally | `npm ls ... --all` exits `ELSPROBLEMS`; `.npmrc` has `legacy-peer-deps=true`. Install-time consistency issue, auth runtime compatibility unverified. | Resolve through a coherent vendor-supported SDK/UI release; rerun npm ls without relying on peer suppression. |

The exact advisory descriptions/fixed versions above are carried forward from the prior repository review; they were not refreshed from external sources in this no-network phase. Do not infer exploitable managed configuration from package presence or claim the vulnerabilities resolved.

## Remediation options

1. **Supported Neon SDK update:** evaluate the vendor-named successor only after obtaining its checked-in/vendor migration guide and package metadata. No package change made.
2. **Transitive upgrades:** do not override Better Auth, coordinated `@better-auth/*`, `better-call`, or Zod without Neon support and full regression coverage.
3. **Official package migration:** likely requires import/path migration. The successor UI package name was identified in prior repository documentation, but source/API/cookie parity is not available locally. Do not assume it is a drop-in replacement.
4. **Temporary mitigation:** no app-side mitigation can establish provider-side Magic Link/OAuth Proxy configuration. Avoid enabling affected flows until managed settings are reviewed; this is an operational recommendation, not a fix for the dependency tree.
5. **Keep architecture unchanged:** possible as a code architecture choice, but not a security sign-off while the current vulnerable transitive versions remain. First verify Neon-managed conditions and obtain a patched supported dependency line.

## Required evidence before migration approval

- Vendor's official `@neon/auth` migration guide and exact package metadata available locally or approved source review.
- Resolved package versions and peer tree from a candidate lockfile; patched Better Auth/Zod and coherent related package versions.
- Explicit cookie continuity/migration behavior, including existing browser sessions, secret rotation, domain/path/same-site behavior, and rollback.
- Compile/type/build checks against current Next.js App Router and React versions.
- Offline and authenticated tests for signup, login, Google OAuth, reset flow, logout, session lookup, auth catch-all handler, server actions, `src/proxy.ts`, protected APIs, and verified-email profile linking.
- Neon confirmation of hosted server version and advisory-specific plugin/storage/rate-limit settings.

## Concrete compatibility acceptance checklist

An SDK migration proposal remains blocked until each line has attached evidence:

| Gate | Evidence required | Current result |
| --- | --- | --- |
| Vendor support | Official migration guide and currently supported package version | **NOT VERIFIED** locally; successor package/guide absent |
| App Router APIs | `@neon/auth` exports for client, server, handler, and proxy/middleware; supported Next range includes installed Next `16.4.6` | **NOT VERIFIED** |
| Auth calls | Signup, password login, Google OAuth, password reset, logout, and session API request/response types map without changing app behavior | **NOT VERIFIED** |
| Cookie continuity | Current cookie names/attributes/signature/session format, new SDK compatibility, secret handling, and behavior for sessions created before upgrade | **NOT VERIFIED**; cannot be inferred from the current SDK's `cookies.secret` option |
| Protected requests | Existing server actions, `/api/auth/[...path]`, `/api/auth/me`, `src/proxy.ts`, and protected API requests continue accepting the intended session | **NOT VERIFIED** live; static current wiring only |
| Profile linkage | Stable user ID and verified-email claims preserve `User.neonAuthUserId`, conflict handling, and StudentProfile creation/linking | **NOT VERIFIED** for successor identity contract |
| Dependency remediation | Candidate lockfile resolves Better Auth `>=1.7.7`, Zod `>=4.6.6`, and compatible coordinated `@better-auth/*`/`better-call` versions | **NOT VERIFIED**; do not assume package rename fixes advisories |
| Peer integrity | `npm ls` succeeds without `legacy-peer-deps` hiding an invalid graph, or vendor documents why a peer exception is supported | **NOT VERIFIED** |
| Regression | Build/type/lint, current offline outage contract, and isolated authenticated sign-up/login/OAuth/reset/logout/session-cookie/protected-route tests pass | Offline outage/render tests only; successful authenticated continuity **NOT VERIFIED** |

Passing the local source-contract checks below is not a substitute for any missing runtime/vendor evidence. Until all gates are reviewed, keep the installed SDK and all auth configuration unchanged.

## Phase 4 local regression boundary

`tests/local/auth-session-contract.spec.ts` statically guards the current implementation's credentialed, no-store session lookup, 401-vs-outage behavior, server cookie-secret wiring, auth handler/middleware delegation, email login/registration, and logout SDK call. These checks can catch accidental local contract drift; they cannot emulate or verify a session created by Neon Auth, and they do not test cross-SDK cookie continuity. Existing offline browser checks exercise unauthenticated redirects and auth outage behavior only.

**Current decision:** Compatibility **NOT VERIFIED**; dependency upgrade **NOT AUTHORIZED/PERFORMED**; current security findings **UNRESOLVED**; production release **BLOCKED**.
