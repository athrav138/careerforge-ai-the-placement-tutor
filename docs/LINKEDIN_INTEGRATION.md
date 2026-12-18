# LinkedIn Integration Architecture & Operations

> **Historical implementation record — retired from the current application (2026-12-17).** The current checkout has no LinkedIn authorization, import, analytics, or student-facing module. The architecture and endpoint names below describe the former implementation and are retained for historical context only. Do not use this page as setup instructions or configure its environment variables. Legacy schema and migration history remain untouched pending a separately reviewed database-cleanup plan.

## Overview
The former implementation used LinkedIn **OpenID Connect (OIDC)** and a structured manual/JSON import pipeline for career profile data.

## Former OAuth & OIDC capabilities
- **Protocol:** OAuth 2.0 Authorization Code Flow with **PKCE (`S256`)**, `state`, and `nonce` bound to the authenticated `studentProfileId` in an `HttpOnly`, `SameSite=Lax` signed cookie (`linkedin_oauth_state`, 10-minute TTL).
- **Scopes:** `openid profile email` (standard LinkedIn Sign In with LinkedIn using OpenID Connect).
- **Token Handling:** Tokens are exchanged server-side only (`src/app/api/linkedin/callback/route.ts`), `id_token` is verified against LinkedIn's JWKS (`https://www.linkedin.com/oauth/openid/jwks`), and access/refresh tokens are **not** persisted at rest or returned to the browser.
- **Permitted OIDC Fields:** `sub` (stored as `linkedin:sub:<sub>` in `sourceReference`), `name`, `given_name`, `family_name`, `picture`, `email`.
- **Provider Limitations:** Standard LinkedIn OIDC does **not** expose `headline`, `about`, `skills`, `experience`, or `education`. Those fields are supported via the structured import endpoint (`/api/linkedin/import`) and persisted with explicit provenance (`importSource`, `sourceType`, `evidenceType`, `verified: false`).

## Retired environment variable names

These names were used by the former integration and are not read by the current application. Do not add them to a deployment environment for this checkout.

- `LINKEDIN_CLIENT_ID` (formerly required for OAuth)
- `LINKEDIN_CLIENT_SECRET` (formerly required for OAuth and state signing)
- `LINKEDIN_REDIRECT_URI` (formerly used to override the callback URL)

Historical provider references and protocol details below are retained as an implementation record, not an invitation to register or configure a developer app.

## Historical API surface (removed from current application)
- `GET /api/linkedin/connect` — Initiates OIDC authorization for authenticated users.
- `GET /api/linkedin/callback` — Validates `state`/`nonce`/PKCE, verifies `id_token` or `/v2/userinfo`, prevents duplicate cross-user linking (`linkedin_already_linked`), and upserts `LinkedInProfile`.
- `POST /api/linkedin/import` — Validates and idempotently persists structured profile, skill, experience, and education data (`src/lib/linkedin-import-service.ts`).
- `GET /api/linkedin/profile` — Returns the authenticated user's persisted `LinkedInProfile` and child records.
- `GET /api/linkedin/analytics` — Computes profile completeness, skill breakdown, and career insights from persisted data.
- `POST /api/linkedin/disconnect` — Idempotently removes `LinkedInProfile` and cascading child records for the authenticated user.

## Historical test and provider record

The original OAuth/import/disconnect specs have been removed with the application module. Historical test counts and provider verification notes are not results for the current checkout. No live provider setup is part of the current product.
