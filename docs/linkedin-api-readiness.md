# LinkedIn API readiness

> **Archived planning snapshot:** This assessment predates the later LinkedIn authorization/import implementation and its subsequent retirement from the current application. Its “current status” and proposed portal checks are historical, not active setup instructions. Current status and retained compatibility references are documented in [the integration retirement audit](EXTERNAL_INTEGRATION_RETIREMENT.md).

## Current status

The repository contains no LinkedIn OAuth callback, API client, access-token storage, LinkedIn client configuration, or LinkedIn API endpoint. The current import flow is user-submitted information. A profile URL is stored as a reference only and is not used to retrieve profile data. `apiConnectionStatus` therefore remains `NOT_CONNECTED` until an approved OAuth flow is implemented and verified.

The LinkedIn Developer Portal app and its granted products/scopes were not available for this repository audit. API access is **BLOCKED_PENDING_EXTERNAL_VERIFICATION**.

## Verify before implementing OAuth

In the LinkedIn Developer Portal, inspect the intended app and record:

- App identity and approved products.
- OAuth redirect URLs for local, preview, and production environments.
- The exact granted scopes shown on the app's Auth tab.
- Whether the product is available for the intended CareerForge use case and users.
- Token lifetime, refresh-token eligibility, revocation behavior, and API request limits.
- The endpoints and response fields supported by those exact scopes.

Do not infer permissions from another LinkedIn app or from the existence of a profile URL. Request only least-privilege scopes. LinkedIn's self-serve OpenID Connect product provides lite member identity/profile claims; it does not imply access to full employment history, the complete skills list, or every other profile section. Member-post retrieval uses restricted `r_member_social` access and requires LinkedIn approval.

## OAuth implementation requirements when approval is confirmed

1. Use the authorization-code flow and exact approved scopes.
2. Generate and verify a one-time `state` value to protect the callback from CSRF.
3. Validate callback issuer, redirect URI, authorization errors, and token responses.
4. Keep client secrets server-only. Encrypt access and refresh tokens at rest; never return them to a browser.
5. Track granted scopes, expiration, refresh outcome, and revocation state. Handle expired or revoked authorization without deleting user-submitted data.
6. Fetch only documented endpoints and fields available to the verified app. Keep per-field provenance as `LINKEDIN_API`; do not label URL-submitted fields as API data.
7. Do not scrape LinkedIn pages, automate an authenticated browser, or request LinkedIn passwords.

## Manual import remains available

Manual imports are stored as `USER_SUBMITTED` and `SELF_REPORTED`, with the supplied profile URL as a reference. This is not proof that the URL belongs to the user or that the supplied details appear on LinkedIn. Review and explicit confirmation are required before saving. Fields unavailable through approved API scopes must remain available through user-authorized manual import where CareerForge supports them.

## API documentation checked

- [Sign In with LinkedIn using OpenID Connect](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2)
- [Getting Access to LinkedIn APIs](https://learn.microsoft.com/en-gb/linkedin/shared/authentication/getting-access)
- [LinkedIn Posts API permissions](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api?view=li-lms-2026-07)
