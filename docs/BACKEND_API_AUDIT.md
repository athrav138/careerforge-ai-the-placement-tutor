# Backend API Audit

**Date:** 2026-12-05  
**Phase:** A — static route inventory and sampled review  
**Boundary:** No API was invoked against a live database or provider.

## API surface

The repository contains 75 App Router API handlers. Static search found `getCurrentUser()` in 74; the remaining `/api/auth/[...path]` route delegates to Neon Auth's catch-all handler. This count is not proof that every authenticated route enforces object ownership correctly.

Routes cover auth/session, profile, dashboard/readiness, career, skill analysis, roadmap, resume, aptitude, interviews, projects, GitHub/LinkedIn, jobs/applications, mentor, notifications, and actions. Shared libraries centralize portions of career, readiness, skill, project, roadmap, mentor, and authentication behavior.

## Findings from sampled source

- Authenticated routes generally check for a `studentProfileId` and query by that identifier; object-level ownership still needs a complete route-by-route audit and tests.
- Auth error handling varies: some handlers wrap session resolution and return stable JSON/503 responses; other handlers have auth lookup outside `try`, which can produce framework errors rather than the route's JSON contract.
- Runtime request validation is inconsistent. Sampled LinkedIn import fields are largely cast/trimmed without a schema; one date parser uses `any`-typed inputs. A shared validation/body-size strategy is not apparent.
- **Resolved in Phase C:** Resume upload now bounds request bytes before multipart parsing, checks file signatures, and caps PDF pages and extracted text. DOCX decompressed-size bounds remain unresolved.
- Gemini service code validates response shape and uses a timeout/retry pattern in the mentor path. Provider configuration, quota limits, prompt abuse controls, and live response behavior remain unverified.
- GitHub sync validates token/username types, encrypts tokens before persistence, and batches database writes. Live scope/rate-limit/token revocation behavior remains unverified.
- The project recommendations display endpoint was changed in the current worktree to read saved rows; the refresh endpoint performs generation/upserts. Neither path was exercised in this phase.

## Required Phase C work

Review all 75 handlers for method, authentication, validation, body limits, ownership filters, transaction boundaries, error status/body, pagination, rate limits, and retry behavior. Add or update offline contract tests. Do not execute database-backed integration scripts or migrations without separate approval.

**Phase A status:** Static surface inventoried; full authorization/validation audit and API tests remain open.

## Phase C progress — local API reliability review

**Status: IN PROGRESS; upload hardening implemented, broader route review remains open.**

The resume upload handler now reads the multipart body through a streaming byte cap (5 MiB file allowance plus 64 KiB multipart overhead) before calling `formData()`. It validates PDF/DOCX signatures rather than trusting the browser MIME type, caps PDF parsing at 100 pages, caps extracted text at 500,000 characters, sanitizes the stored filename, and returns explicit 400/413 responses for invalid/oversized uploads. The request body is copied into an ArrayBuffer before multipart parsing to satisfy the current TypeScript DOM types.

Initial inspection confirmed Mammoth 1.13.0 uses JSZip without a handler-level decompressed-size or entry-count limit. Phase C1 now places the bounded ZIP reader and worker boundary before Mammoth; see the subsection below.

### Phase C1 — bounded DOCX processing

The previous Mammoth-to-JSZip archive-loading path has been replaced with `src/lib/safe-docx.ts`. It reads ZIP central-directory metadata, validates local headers and data descriptors, rejects ZIP64, encryption, unsupported compression, duplicate entries, malformed paths, overlapping entries, CRC mismatches, excessive compression ratios, and malformed ZIP/XML content. Every file entry is streamed through Node zlib with an actual per-entry output cap and CRC check; total actual expanded bytes are capped at 16 MiB. Archive limits are 5 MiB compressed input, 128 entries, 4 MiB per entry, compression ratio 100:1, 4 MiB per parsed XML component, and 12 MiB total retained parser XML. Only the fixed XML/relationship components Mammoth needs are retained; other safe components are validated and discarded.

Mammoth runs in a Node worker with a 64 MiB old-generation heap cap, 16 MiB young-generation cap, 4 MiB stack cap, and an 8-second processing timeout. ZIP decompression also has an 8-second deadline. Parsed XML rejects `DOCTYPE` and `ENTITY` declarations before Mammoth's XML parser sees it. The upload route explicitly uses the Node.js runtime.

**Phase C1 result: PASS for the implemented local threat model.** The code and fixtures exercise valid text extraction; bad signature/archive; dishonest declared expanded size; archive entry count; aggregate expanded size; individual entry size; compression ratio; path traversal and unexpected root paths; encryption; malformed compressed data; worker timeout; and DTD/entity declarations. The full route's real authenticated upload and platform worker resource behavior remain unverified without an isolated integration environment. No dependency was added or updated.

The existing `scripts/audit-routes.mjs` scanned all 75 routes and flagged possible ownership leaks across dynamic routes. Manual review of sampled routes confirmed explicit student ownership checks before mutating/deleting the sampled action, assessment, interview, mentor, resume, project recommendation, and roadmap records; scanner matches are heuristic and are not treated as confirmed IDORs. A complete route-by-route test-backed ownership review remains outstanding. Twelve handlers have no route-local `catch`; provider/database failure behavior is not yet consistent across every handler. The scanner and source review did not connect to any service.

Read-only GET handlers `/api/analytics`, `/api/readiness`, and `/api/readiness/summary` currently call the daily-readiness snapshot writer. This is a side effect in GET semantics and can make reads depend on a successful write. Refactoring this requires reviewing snapshot requirements and callers; deferred pending that review.

`/api/career/roles` now returns a stable JSON 500 for auth-provider failure, real query failures, and legacy-fallback query failures. It retains the schema-missing fallback and returns 401 only when authentication resolves to no user. The offline suite exercises auth outage behavior, but no isolated database mock currently verifies each schema/error branch.

### Phase C checks run

- `npx.cmd tsc --noEmit` — first run failed on the multipart `BodyInit` typing; after using an explicit ArrayBuffer, it passed (exit 0).
- `npx.cmd playwright test --config=playwright.local-unit.config.ts tests/local/bounded-request-body.spec.ts` — exit 0; 6/6 passed, including streaming size limits and PDF/DOCX signature checks.
- `npx.cmd next build` — exit 0 after the upload and career-role changes; compiled, TypeScript completed, and 84 static pages generated. The script bypasses `prisma generate` and did not run migration/import/database commands.
- `tests/run-offline.ps1 -Suite offline` — exit 0; 28/28 passed. These tests cover offline auth/API behavior and public/unauthenticated browser paths, not authenticated database-backed module behavior.
- `node scripts/audit-routes.mjs` — completed; 75 routes, 26 dynamic routes analyzed, heuristic ownership flags require manual review.
- `npx.cmd eslint src/app/api/career/roles/route.ts src/app/api/resume/upload/route.ts src/lib/bounded-request-body.ts src/lib/resume-file-type.ts tests/local/bounded-request-body.spec.ts` — exit 0.
- `npx.cmd playwright test --config=playwright.local-unit.config.ts tests/local/safe-docx.spec.ts tests/local/bounded-request-body.spec.ts` — exit 0; 18/18 passed.
- `npx.cmd eslint src/lib/safe-docx.ts src/app/api/resume/upload/route.ts src/lib/bounded-request-body.ts src/lib/resume-file-type.ts tests/local/safe-docx.spec.ts tests/local/bounded-request-body.spec.ts` — exit 0.
- `npx.cmd tsc --noEmit` — exit 0 after bounded DOCX parser and worker integration.
- `npx.cmd next build` — exit 0 after bounded DOCX parser and worker integration; 84 static pages generated.

No Neon connection, database writes, migrations, imports, or seeds were run.

### Phase C2 — GET-handler persistence audit

**Status: COMPLETE LOCALLY; no live database verification.** The TypeScript AST inventory scanned all 76 API route files and found 48 exported GET handlers. Source and called-service review identified the following prior persistence paths:

| GET route | Called writer and behavior | Repeated GET behavior before fix | Correction |
| --- | --- | --- | --- |
| `/api/analytics` | `storeDailyReadinessSnapshot` created a row if none existed today, otherwise updated the newest same-day row. | Usually one same-day row, but concurrent first requests could both observe no row and create duplicates; each later GET also rewrote the row. | Removed the write from GET. The analytics client now calls `/api/readiness/snapshot` with POST before loading history. |
| `/api/readiness` | `storeDailyReadinessSnapshot` after calculating readiness. | Same create/update and concurrent duplicate risk. | Removed the write; GET now computes and returns readiness only. |
| `/api/readiness/summary` | `storeDailyReadinessSnapshot` after calculating readiness. | Same create/update and concurrent duplicate risk. | Removed the write; GET now returns the summary only. |
| `/api/aptitude/assessments/[id]` | Local `submitAssessment` updated answer correctness and attempt completion after the timer expired. Errors were caught inside the helper, so partial writes could be hidden. | First expired GET mutated state; later GETs saw completed state. | Removed auto-submit from GET. Explicit submission is handled by the existing authenticated POST `/api/aptitude/attempts/[id]/submit`. |
| `/api/aptitude/attempts/active` | Local `submitExpiredAssessment` updated answers and attempt state after timeout, also catching errors around the write sequence. | First expired GET mutated state; repeated GET behavior depended on whether the attempt update succeeded. | GET now returns `expiredAttemptId`; the dashboard explicitly POSTs to the existing submit route before navigating to results. Finalization uses its transaction and row lock. |
| `/api/jobs/recommended` | `getRecommendedJobs` called `refreshJobRecommendations`, which upserted a recommendation for each active job. | Every GET recomputed and updated persisted recommendations. | GET now selects saved active recommendations. The existing POST continues to refresh/upsert matches. The empty state now tells students to use “Refresh matches.” |
| `/api/professional-evidence` | If no saved evidence existed, GET called `generateProfessionalEvidence`, which deleted and recreated the student's evidence rows in a transaction. | Repeated GETs reran the delete/recreate transaction when records remained empty. | Added a pure `buildProfessionalEvidence` computation for GET fallback; POST remains the persistence operation. |
| `/api/profile/optimization` | `calculateProfileOptimization` generated and persisted professional evidence when no saved evidence existed. | Repeated GETs could rerun the evidence rebuild. | The fallback now uses pure `buildProfessionalEvidence`; GET returns a computed view without persistence. |

The replacement `POST /api/readiness/snapshot` derives the student profile from the authenticated session and accepts no client-supplied student ID. The shared snapshot service locks the owning `StudentProfile` row, then updates the existing same-day row or creates one. This serializes concurrent calls through the service without schema changes and retains historical snapshots. The analytics page invokes this POST before its GET history request, preserving the existing daily recording behavior as an explicit write operation.

Other reviewed GET paths call read-only service methods. `/api/action-center` uses `getActionCenter` (read-only); recommendation refresh and action generation stay under POST endpoints. `/api/auth/[...path]` delegates to Neon Auth's protocol handler and is provider-managed, not a CareerForge Prisma writer. The audit script `scripts/audit-get-side-effects.mjs` found zero flagged writer calls across the 48 GET handlers after the changes. This is static evidence, not a substitute for C3's complete authorization/ownership matrix.

### C2 regression checks

- `npx.cmd playwright test --config=playwright.local-unit.config.ts tests/local/get-side-effect-contract.spec.ts tests/local/readiness-analytics.spec.ts` — exit 0; 11/11 passed. The new GET contract test parses the previously affected route handlers and checks that they no longer invoke known persistence writers; another assertion checks the authenticated POST snapshot boundary and per-student serialization logic. These are local source-contract tests, not requests against a real or mocked Prisma database.
- `npx.cmd tsc --noEmit` — exit 0.
- Targeted ESLint across changed services, route handlers, UI, audit script, and tests — exit 0.
- `node scripts/audit-get-side-effects.mjs` — 76 route files scanned; 48 GET handlers; zero known side-effect writer calls after changes.

**Limitations:** No PostgreSQL-backed concurrency test was run. The schema has no unique student/day snapshot key; duplicate prevention currently relies on every snapshot writer using the service's student-row lock. The explicit POST's same-day update behavior and the dashboard expired-attempt POST flow remain unverified against an authenticated database. Production build is deferred until the final Phase F verification run.

### Career dashboard optional-schema fallback

The dashboard Career analysis section now treats `SkillGap` and `CareerRecommendation` as optional reads for legacy database schemas. It still loads the student's saved `CareerAnalysis` independently. Only recognized missing table/column errors use empty lists; other database failures propagate to the section error state. The shared fallback contract has local tests confirming both behaviors. No authenticated database request was made.
