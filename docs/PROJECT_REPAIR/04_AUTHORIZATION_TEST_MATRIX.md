# Phase 3B Authorization Test Matrix

**Date:** 10 December 2026
**Status:** BLOCKED — two-account runtime isolation not run

## Runtime prerequisite

The available integration database configuration has previously returned PostgreSQL authentication failure `28P01`, and the intended Neon project/branch identity, isolation from production, and backup/recovery state have not been independently verified. No environment values were read for this report. No database request was made. Therefore no two-account result is claimed.

## Resource matrix

| Resource / route group | Expected owner boundary | Account A/B status | Required runtime cases |
|---|---|---|---|
| Student profile and preferences (`/api/profile*`, `/api/settings/preferences`) | Current `user.id`/`studentProfileId`; no client-selected owner | BLOCKED | Own read/update; cross-user read/update; unauthenticated; malformed body. |
| Resume rows, analyses, downloads, object keys (`/api/resume*`) | Resume ID plus session profile; storage key profile and resume IDs must match | BLOCKED | Own list/read/analyze/download/delete; foreign read/update/delete/analyze/download; stale/mismatched storage key. |
| Aptitude attempts, answers, results, skill analysis (`/api/aptitude*`) | Attempt ID plus session profile; question must belong to attempt | BLOCKED | Own attempt/answer/submit/results; foreign read/answer/submit/result; malformed IDs; missing session. |
| Interview sessions, answers, results (`/api/interview/sessions*`) | Session ID plus session profile; answers belong to session | BLOCKED | Own create/read/answer/submit/result; foreign read/update/submit; malformed IDs; missing session. |
| Roadmaps and tasks (`/api/roadmap*`) | Roadmap/task nested owner equals session profile; resume source is same owner | BLOCKED | Own read/update/refresh; foreign roadmap/task/resume; stale references; missing session. |
| Skill Gap and readiness (`/api/skills/analysis`, `/api/readiness*`, analytics) | Service receives current session profile ID | BLOCKED | Own read/snapshot/history; cross-user isolation; unauthenticated behavior. |
| Career analyses and role recommendations (`/api/career*`) | Analysis and student inputs derive from current profile; roles are shared catalog | BLOCKED | Own analyze/read; foreign data isolation; role ID validation; unauthenticated behavior. |
| Project catalog and recommendations (`/api/projects*`) | Catalog is shared; saved recommendation ID must match current profile | BLOCKED | Shared catalog access; own status read/update; foreign recommendation read/update; malformed ID. |
| GitHub connections, repositories, featured records (`/api/github*`) | Current profile's connection owns all queried repositories/featured records | BLOCKED | Own OAuth/sync/read/disconnect; foreign IDs; invalid OAuth state; token never returned. |
| LinkedIn profile/evidence (`/api/linkedin*`) | Current profile owns imported/profile records | BLOCKED | Own read/import/disconnect; foreign data isolation; invalid input; provider unavailable behavior. |
| Mentor conversations/messages (`/api/mentor/conversations*`) | Conversation ID must be owned by current profile before read/write/delete | BLOCKED | Own create/read/message/delete; foreign read/message/delete; malformed ID. |
| Career actions and professional evidence (`/api/action-center*`, `/api/professional-evidence`) | Current profile ID scopes action/evidence service operations | BLOCKED | Own list/create/complete/reopen/delete; foreign ID mutations; missing session. |
| Portfolio sharing (`/api/portfolio/share`, public `/portfolio/[profileId]`) | Share settings are user-owned; public rendering only when visibility is PUBLIC | BLOCKED | Private profile unavailable anonymously; public profile reveals intended fields only; toggle off revokes access. |
| Static question/role/project references | Shared data; no private student records | BLOCKED | Auth gate behavior and no personal data in response. |
| Neon Auth catch-all and session (`/api/auth*`) | Provider-managed identity and current session; no client-supplied owner ID | BLOCKED | Real sign-up/login/session refresh/logout invalidation/expired session. |
| Jobs, applications, notifications | No dedicated route matching `/api/jobs*` or `/api/notifications*` was found in current API inventory. | NOT APPLICABLE TO CURRENT API; feature integration unresolved | Verify whether intentionally out of scope or missing endpoints in the relevant module phase. |

## Expected versus actual test results

| Test group | Passed | Failed | Blocked / not run |
|---|---:|---:|---:|
| Two-account own-resource controls | 0 | 0 | 13 user-owned resource groups |
| Cross-account read/write/delete attempts | 0 | 0 | 13 user-owned resource groups |
| Missing-auth and malformed-ID integration checks | 0 | 0 | All routes requiring live server/session context |
| Public portfolio privacy checks | 0 | 0 | 1 resource group |
| Live Neon Auth lifecycle | 0 | 0 | Sign-up, login, refresh, logout, expiry |

**Total two-account runtime tests executed: 0.** The 222 local and 28 offline browser/API tests passed, but they are not account A/B database isolation tests and are not counted here.

## Gate to unblock

Use an existing approved isolated Neon branch only after its project/branch identity and non-production status are independently verified. Confirm dedicated test credentials and cleanup ownership. Do not use `.env` production configuration or bypass environment guards. Then implement/run the route-specific integration matrix and retain only redacted evidence.
