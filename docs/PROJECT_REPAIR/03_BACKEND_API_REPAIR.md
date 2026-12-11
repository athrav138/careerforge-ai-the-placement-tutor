# Phase 3: Backend API Authorization Audit and Repair

**Date:** 10 December 2026
**Status:** PASS WITH LIMITATIONS
**Static route review:** 78/78 handler files inventoried and reviewed for authentication entry, resource class, and direct or delegated ownership boundary.
**Runtime cross-account review:** BLOCKED; no verified isolated Neon/Auth target is available.

## Audit method and limits

Reviewed all `src/app/api/**/route.ts` files, their exported HTTP methods, session checks, direct Prisma filters, session-owned helper arguments, and the 18 alerts emitted by `node scripts/audit-routes.mjs`. The scanner looks for an owner field in only the next ten lines after an ID-related Prisma call, so it misses checks performed after lookup and nested relation filters. The classifications below are based on the route execution paths, not the scanner alone.

77 routes call `getCurrentUser()`. `/api/auth/[...path]` delegates authentication protocol handling to Neon Auth. No admin/operator API role was found; business routes are student-session routes, static reference-data routes, or the provider's auth protocol. Absence of a separate role check is expected for these student-facing routes. The static review does not verify Neon Auth cookies, provider sessions, database behavior, concurrency, or two-account isolation.

## Route-by-route inventory

`Student-owned` means the authenticated user's `studentProfileId`/`user.id` scopes the query directly or is passed into the called service. `Parent-owned` means the route verifies a parent record's owner and uses its related IDs only after that check. `Reference` means shared question/catalog data with no student-owned record returned. All routes below require an authenticated student session except the Neon Auth catch-all, which is the provider's protocol endpoint.

| # | Route | Method(s) | Authorization boundary and review result |
|---:|---|---|---|
| 1 | `/api/action-center/[id]/complete` | POST | Student-owned `CareerAction`; transactional `updateMany` and follow-up query include `studentProfileId`. |
| 2 | `/api/action-center/[id]/reopen` | POST | Student-owned `CareerAction`; transactional writes include `studentProfileId`. |
| 3 | `/api/action-center/[id]` | DELETE | Student-owned `CareerAction`; delete filter includes both ID and `studentProfileId`. |
| 4 | `/api/action-center/generate` | POST | Passes session `studentProfileId` to generator and rejects mismatched returned owner IDs. |
| 5 | `/api/action-center` | GET, POST | GET passes session profile ID to reader; POST uses shared helper with the session resolver. |
| 6 | `/api/analytics` | GET | Student-owned; analytics service receives session profile ID. GET is read-only in current route/service path. |
| 7 | `/api/aptitude/assessments/[id]` | GET | Parent-owned attempt; explicit `studentProfileId` comparison before response. Foreign attempt currently returns 403. |
| 8 | `/api/aptitude/assessments` | POST | Student-owned attempt creation; attempt owner comes from session, not request body. |
| 9 | `/api/aptitude/attempts/[id]/answers` | POST | Parent-owned attempt; `lockOwnedAttempt` receives session profile ID; question must belong to that attempt. |
| 10 | `/api/aptitude/attempts/[id]/result` | GET | Parent-owned attempt; explicit owner check before result response. Foreign attempt currently returns 403. |
| 11 | `/api/aptitude/attempts/[id]/skills` | GET | Parent-owned attempt; explicit owner check; related student profile query uses session ID. |
| 12 | `/api/aptitude/attempts/[id]/submit` | POST | Parent-owned attempt; finalizer receives session profile ID and locks only an owned attempt. |
| 13 | `/api/aptitude/attempts/active` | GET | Student-owned active-attempt query uses session profile ID. |
| 14 | `/api/aptitude/attempts` | GET | Student-owned attempt list uses session profile ID. |
| 15 | `/api/aptitude/questions` | GET | Authenticated shared question-bank data; no student record is selected or mutated. |
| 16 | `/api/aptitude/summary` | GET | Student-owned summary queries use session profile ID. |
| 17 | `/api/aptitude/weak-skills/[skillId]` | GET | Student-owned skill-performance query; ID is combined with session profile ID. |
| 18 | `/api/aptitude/weak-skills/analyze` | POST | Session attempt ownership is checked before skill-gap writes; foreign attempt is denied. |
| 19 | `/api/aptitude/weak-skills` | GET | Student-owned skill-performance list uses session profile ID. |
| 20 | `/api/auth/[...path]` | GET, POST | Neon Auth catch-all owns authentication protocol handling; no application record IDs accepted here. |
| 21 | `/api/auth/me` | GET | Returns safe projection from the current verified session, not a client-supplied user ID. |
| 22 | `/api/career/analyze` | POST | Student-owned career analysis; profile and skills derive from current session; role ID resolves shared catalog data. |
| 23 | `/api/career/roles` | GET | Authenticated shared CareerRole catalog; no user-owned record returned. |
| 24 | `/api/dashboard/overview` | GET | Passes session profile ID to dashboard service; response is private/no-store. |
| 25 | `/api/github/activity` | GET | Student-owned GitHub connection/repository data uses current profile connection. |
| 26 | `/api/github/analytics` | GET | Student-owned GitHub aggregation uses current profile/connection. |
| 27 | `/api/github/callback` | GET | Requires current session and validates OAuth state before storing token for that session profile. |
| 28 | `/api/github/connect` | GET | Requires current session; OAuth state is generated for the session. |
| 29 | `/api/github/disconnect` | POST | Disconnect query is scoped by current profile. |
| 30 | `/api/github/featured` | GET, PATCH | Featured repositories are resolved through current profile's connection; mutation validates repository/connection membership. |
| 31 | `/api/github/profile` | GET | Reads the current profile's GitHub connection and derived profile information. |
| 32 | `/api/github/repositories/[id]` | GET | Resolves current profile's connection, then selects repository by its `connectionId`; no arbitrary repository ID alone. |
| 33 | `/api/github/repositories` | GET | Repository list is scoped through current profile's connection. |
| 34 | `/api/github/skills` | GET | Skill inference is based on current profile's synchronized repository data. |
| 35 | `/api/github/status` | GET | Returns connection state for current profile only. |
| 36 | `/api/github/sync` | POST | Calls sync helpers with session profile ID; submitted PAT path stores/syncs for that same profile. |
| 37 | `/api/interview/sessions/[id]/active` | GET | Parent-owned interview session; explicit profile comparison before response. Foreign session currently returns 403. |
| 38 | `/api/interview/sessions/[id]/answers` | POST | Session query includes current `studentProfileId`; answer must belong to that session; update transaction rechecks active session with owner ID. |
| 39 | `/api/interview/sessions/[id]/result` | GET | Parent-owned session; explicit owner comparison before evaluation response. Foreign session currently returns 403. |
| 40 | `/api/interview/sessions/[id]/submit` | POST | Parent-owned session checked before completion update; supplementary roadmap lookup uses current profile ID. |
| 41 | `/api/interview/sessions` | POST, GET | Create/list operations bind session ownership to current profile ID. |
| 42 | `/api/linkedin/analytics` | GET | LinkedIn profile and aggregates are queried for current profile. |
| 43 | `/api/linkedin/disconnect` | POST | Disconnect operation targets current profile's LinkedIn record. |
| 44 | `/api/linkedin/import` | POST | Import is bound to current profile; supplied profile evidence is input, not a target owner ID. No provider API access is assumed. |
| 45 | `/api/linkedin/profile` | GET | Reads only current profile's LinkedIn record. |
| 46 | `/api/mentor/conversations/[id]/messages` | POST | Loads conversation, compares its owner to session profile before creating/returning messages; context service receives current profile ID. Foreign conversation currently returns 403. |
| 47 | `/api/mentor/conversations/[id]` | GET, DELETE | Shared helper checks conversation owner against session profile before returning or deleting. Foreign conversation currently returns 403. |
| 48 | `/api/mentor/conversations` | GET, POST | Conversation list/create bind to current profile ID. |
| 49 | `/api/placement-preparation` | GET | Service receives current profile ID and selects student-specific readiness/preparation data. |
| 50 | `/api/portfolio/share` | GET | Reads preferences by current `user.id`; emitted path uses the current session profile ID only when visibility is PUBLIC. |
| 51 | `/api/professional-evidence` | GET, POST | Both read and generation paths receive current profile ID. |
| 52 | `/api/profile/optimization` | GET | Optimization service receives current profile ID. |
| 53 | `/api/profile/preferences` | GET | Preferences service receives current `user.id`; response is private/no-store. |
| 54 | `/api/profile` | GET, PUT, POST, PATCH | Profile and nested skill writes are bound to session user/profile; request cannot select another student's profile. |
| 55 | `/api/projects/[id]` | GET | Project is shared catalog data; saved recommendation state uses composite current-profile/project key. Scanner alert is a false positive for public catalog lookup. |
| 56 | `/api/projects/recommendations/[id]` | GET, PATCH | Recommendation owner is checked against current profile before response/update; foreign recommendation currently returns 403. |
| 57 | `/api/projects/recommendations/history` | GET | History query uses current profile ID. |
| 58 | `/api/projects/recommendations/refresh` | POST | Refresh service uses current profile ID. |
| 59 | `/api/projects/recommendations` | GET | Saved recommendations are filtered by current profile ID. |
| 60 | `/api/projects` | GET | Project catalog/recommendation response is authenticated and personalized using session profile; no client owner ID. |
| 61 | `/api/readiness/history` | GET | Snapshot history uses current profile ID. |
| 62 | `/api/readiness` | GET | Readiness service receives current profile ID. |
| 63 | `/api/readiness/snapshot` | POST | Computes and stores snapshot for current profile ID only; no client owner ID accepted. |
| 64 | `/api/readiness/summary` | GET | Summary service receives current profile ID. |
| 65 | `/api/resume/[id]/analysis` | GET | Resume lookup combines ID and current profile ID; integrations are computed with current profile context. |
| 66 | `/api/resume/[id]/analyze` | POST | Resume lookup is owner-scoped; storage key identity must match session profile and resume ID before processing. |
| 67 | `/api/resume/[id]/download` | GET | Resume lookup and storage key identity both verify session profile and resume ID before download. |
| 68 | `/api/resume/[id]` | GET, DELETE | Read/delete lookups are owner-scoped; delete uses `deleteMany` with ID and profile; storage removal checks parsed ownership. |
| 69 | `/api/resume` | GET | Resume list is filtered by session profile ID. |
| 70 | `/api/resume/upload` | POST | New resume record and storage key use current profile ID; request body cannot choose owner. |
| 71 | `/api/roadmap/[id]` | GET | Roadmap query combines supplied ID and current profile ID. |
| 72 | `/api/roadmap/refresh` | POST | Refresh service receives current profile ID. |
| 73 | `/api/roadmap` | GET, POST | Read/create operations are scoped to current profile; create derives profile from session. |
| 74 | `/api/roadmap/tasks/[id]` | PUT | Task lookup requires nested roadmap owner to equal current profile before update. |
| 75 | `/api/roadmap/update-from-resume` | POST | Resume and roadmap selection are constrained to current profile; no arbitrary owner accepted. |
| 76 | `/api/settings/export` | GET | Export collector receives current `user.id`; response is private/no-store. |
| 77 | `/api/settings/preferences` | GET, PATCH | Settings service reads/updates by current `user.id`; PATCH allowlists one supported preference and value. |
| 78 | `/api/skills/analysis` | GET | Skill Gap service receives current profile ID; missing-schema errors fail closed with service errors. |

## Ownership alert dispositions

The 18 findings below correspond to the scanner output lines. Sixteen are `VERIFIED_SECURE` by source execution path; two are `FALSE_POSITIVE` because the queried record is shared reference/catalog data. No alert is classified as a confirmed vulnerability. These dispositions do not replace the blocked two-account tests.

| # | Route and flagged operation | Disposition | Evidence |
|---:|---|---|---|
| 1 | `/api/aptitude/assessments/[id]` attempt lookup | VERIFIED_SECURE | Explicit `attempt.studentProfileId === user.studentProfileId` gate before response. |
| 2 | `/api/aptitude/attempts/[id]/result` attempt lookup | VERIFIED_SECURE | Explicit owner comparison before result data is returned. |
| 3 | `/api/aptitude/attempts/[id]/skills` attempt lookup | VERIFIED_SECURE | Explicit owner comparison before skill/result data; profile query uses session ID. |
| 4 | `/api/github/repositories/[id]` repository lookup | VERIFIED_SECURE | Parent connection is looked up by session profile; repository lookup is constrained to that connection. |
| 5 | `/api/interview/sessions/[id]/active` session lookup | VERIFIED_SECURE | Explicit session owner comparison before response. |
| 6 | `/api/interview/sessions/[id]/answers` answer lookup | VERIFIED_SECURE | Owned session is established first; answer lookup includes session relationship. |
| 7 | `/api/interview/sessions/[id]/answers` answer update | VERIFIED_SECURE | Update follows owned-session and session-question validation; active-session transaction filter includes profile ID. |
| 8 | `/api/interview/sessions/[id]/result` session lookup | VERIFIED_SECURE | Explicit owner comparison before result response. |
| 9 | `/api/interview/sessions/[id]/submit` session lookup | VERIFIED_SECURE | Explicit owner comparison before completion. |
| 10 | `/api/interview/sessions/[id]/submit` session update | VERIFIED_SECURE | Mutation follows the ownership gate on the same session. |
| 11 | `/api/interview/sessions/[id]/submit` roadmap update | VERIFIED_SECURE | Roadmap is found by current profile ID before related writes. |
| 12 | `/api/mentor/conversations/[id]/messages` conversation update | VERIFIED_SECURE | Owner comparison occurs before writes and mentor context uses current profile ID. |
| 13 | `/api/mentor/conversations/[id]` conversation delete | VERIFIED_SECURE | Shared helper compares owner before delete. |
| 14 | `/api/projects/[id]` project lookup | FALSE_POSITIVE | Project is shared catalog content; user-specific recommendation is fetched with composite current-profile/project key. |
| 15 | `/api/resume/[id]/analyze` career role lookup | FALSE_POSITIVE | CareerRole is shared catalog data; the resume itself is separately looked up by ID plus current profile ID. |
| 16 | `/api/resume/[id]/analyze` resume update | VERIFIED_SECURE | Resume is selected by ID plus current profile; storage key identity is verified. |
| 17 | `/api/resume/[id]/analyze` failure-state update | VERIFIED_SECURE | Same owner-scoped resume was established before processing and failure update. |
| 18 | `/api/roadmap/tasks/[id]` task update | VERIFIED_SECURE | Task lookup includes `roadmap.studentProfileId` equal to session profile before update. |

## Confirmed defects and repair work

No authorization bypass was confirmed in the reviewed route source, so Phase 3C made no authorization code changes and added no vulnerability-specific regression test. Existing route responses vary between 403 for a known foreign object and 404 for missing objects; they do not return the foreign record body. This reveals existence to an authenticated caller who already has an ID, so it is a low-level enumeration signal, not an access bypass. Normalize to 404 if the owner chooses that API convention in a later focused change.

Existing audit evidence identifies inconsistent provider/database error handling and some handlers that rely on framework-level error conversion. Those are reliability/contract gaps and remain outside confirmed ownership bypasses; complete per-handler error-path tests remain outstanding.

## Phase 3 outcome

**PASS WITH LIMITATIONS.** Static route-by-route ownership review is complete; all 18 heuristic alerts have evidence-backed dispositions. Two-account runtime isolation is not verified and remains blocked because no independently verified isolated Neon/Auth target and dedicated test accounts are available. Therefore this does not establish end-to-end authorization security, and Phase 4 should wait for the Phase 3B gate.
