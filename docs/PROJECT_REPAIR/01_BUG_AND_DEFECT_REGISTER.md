# CareerForge AI Bug and Defect Register

**Updated:** 10 December 2026
**Purpose:** Track confirmed defects separately from unresolved compatibility and verification risks. This is a Phase 1 triage register, not a claim that every source path has been reviewed.

## Register

| ID | Severity | Finding | Evidence and confidence | Status / next action |
|---|---|---|---|---|
| BUILD-01 | High | Project guide loader resolved catalog files outside the repository and used a dynamic path expression that made Next trace the whole project. | Reproduced by inspecting `src/lib/project-guide-service.ts` and a Next.js 16.4.6 build warning. With the repository root as `process.cwd()`, the prior `../../prisma/...` paths escaped the project root. | **Fixed in Phase 2.** Loader now uses fixed repository-root paths under `prisma/data`; the production build succeeds without the tracing warning. |
| BUILD-02 | Medium | The combined Prisma generation + Next build command fails when Prisma cannot replace the Windows query-engine DLL. | `npm run build` failed at `prisma generate` with `EPERM` renaming `query_engine-windows.dll.node.tmp...`; Next compilation was not reached by that command. Separate `npx next build` succeeded. | **Open environment blocker.** Node processes were present; no process was terminated. Retry Prisma generation when the engine file is not locked. |
| API-02 | High | Runtime two-account authorization and authenticated integration tests remain unverified. | Static review completed for 78 route files; 77 call `getCurrentUser`, and the remaining auth catch-all delegates to Neon Auth. All 18 heuristic alerts have individual source-based dispositions. | **PASS WITH LIMITATIONS.** Runtime isolation remains blocked until the Neon target and dedicated test accounts are independently verified. |
| DB-01 | Critical | Migration history is not safe to deploy without reconciliation. | Existing `docs/PHASE5B_LIVE_SCHEMA_COMPATIBILITY.md` reports 18 historical ledger rows (16 applied, two rolled back), an out-of-order migration, and a checksum mismatch for `20260926150140_phase4_assessment_engine`. No fresh ledger query was made for this audit. | **Open, release blocker.** Independently establish target identity, recovery point, migration history, and forward-only remediation plan before any migration. |
| DB-02 | Critical | The application schema and the previously inspected production schema differ. | Prior Phase 5B evidence reports absent `RoleSkill`, `ProjectRole`, `LearningResource`, `SkillRelation`, and catalog/import metadata, alongside field/nullability differences. This was not refreshed against the target branch. | **Open, unverified current target.** Maintain compatibility guards and perform read-only re-verification only after target identity and backup prerequisites. |
| DB-03 | High | Historical migration operations may alter or remove persisted data. | Existing forensic/recovery reports describe a ResumeAnalysis migration with destructive historical SQL and a cleanup migration that archives then drops application tables. No SQL was run in this audit. | **Open, safety blocker.** Do not deploy or edit migration history; require reviewed forward-only plan, verified recovery, and exact-target approval. |
| AUTH-01 | High | Real authentication lifecycle and cross-account access are unverified. | Prior inspection reports local auth contract/offline redirect checks only; no live sign-up, login, refresh, logout invalidation, or two-account IDOR suite was run here. | **Open, runtime evidence missing.** Test only against an independently verified isolated environment with dedicated accounts. |
| API-01 | High | Database transaction and concurrency semantics are unverified on PostgreSQL. | Existing report notes lock/transaction logic but only an in-memory serialized-lock test; current Phase 1 did not connect to PostgreSQL. | **Open.** Add or run isolated PostgreSQL concurrency regression coverage after DB readiness is established. |
| INT-01 | High | External integrations are implemented in source but not verified live. | Existing inspection identifies Neon Auth, Gemini, GitHub OAuth/API, LinkedIn, storage/function and Vercel integrations; live provider behavior was not exercised. | **Open.** Verify independently per provider with safe test credentials; accurately label unsupported or unavailable LinkedIn behavior. |
| SEC-01 | High | Existing security audit records unresolved security and dependency concerns. | `docs/PRODUCTION_SECURITY_AUDIT.md` is cited by the existing inspection for auth SDK advisories, upload/parser bounds, rate limiting, authorization, logging, and deployment controls. Advisory status was not refreshed in this audit. | **Open.** Triage findings by current dependency/source evidence; do not upgrade dependencies without compatibility review. |
| DEPLOY-01 | High | Production environment and deployment configuration are not verified. | Existing readiness report states Vercel configuration and environment separation are not evidenced locally; no Vercel settings or deployment were inspected here. | **Open.** Verify build/runtime variables, deployment protections, monitoring, and rollback before release review. |
| UI-01 | Medium | Full authenticated dashboard and responsive interaction coverage is incomplete. | Existing inspection reports route compilation and public/offline flows, but not authenticated module interactions across breakpoints. | **Open.** Complete module-by-module visual and interaction review during UI phase. |
| DATA-01 | Medium | Catalog project guides are local JSON and not persisted by the current importer. | `docs/PROJECT_MODULE_IMPLEMENTATION_REPORT.md` states guide fields are validated locally but are not Project columns or importer writes; the current UI reads the local guide catalog. | **Known limitation, product decision needed before any persistence work.** Keep the local source of truth unless an approved architecture change is made. |
| DATA-02 | Medium | One catalog record has unresolved primary-role ambiguity. | Existing project module report records `e-commerce-api` with two primary roles in an earlier catalog state; the report also records a later remediation. Current changed catalog files have not been independently re-audited in Phase 1. | **Recheck current files.** Do not treat the historical issue as currently present or resolved without running the current offline catalog validator. |
| REPO-01 | High | Working tree contains a large unreviewed changeset and nested worktree. | Current `git status --short`: 19 modified tracked paths, 98 untracked entries, one modified `.worktrees/next-16.4.6` entry; zero staged entries. | **Open, release blocker.** Classify every entry and inspect nested-worktree purpose. Preserve state; do not bulk-clean, stage, or commit. |
| REPO-02 | Medium | Unusual untracked paths have unknown origin and purpose. | Current status includes entries such as `i.str))`, `'`, and `[non-URL`; this audit did not inspect/delete them. | **Open.** Inspect exact contents and provenance before deciding to retain, ignore, or remove. |
| TEST-01 | Medium | Local checks do not establish full workflow correctness. | `npm test`, lint, TypeScript, and Prisma validation passed locally, but live DB, provider, authenticated user journeys, and production build were not rerun in this Phase 1 baseline. | **Open.** Plan explicit test matrix and label blocked checks honestly. |

## Confirmed local defects

`BUILD-01` was reproduced by source inspection and the build warning, then fixed locally. Other high-severity release blockers above are established as **unresolved risks based on prior inspection evidence**, not freshly reproduced defects. Keep that distinction in subsequent reports.

## Remediation order

1. Finish changeset and artifact triage without discarding user work.
2. Review static/build/type failures and the highest-risk authentication/API paths; read applicable Next.js 16 guides before modifying Next.js code.
3. Resolve isolated environment and Neon target identity/recovery prerequisites before any live database integration tests.
4. Perform current schema/ledger compatibility review using guarded read-only access, then plan any forward-only migration work separately.
5. Complete module workflows, provider checks, security review, and end-to-end verification.
6. Prepare GitHub and deployment actions for review only after code, database, and release evidence is complete.

## Phase 1 to Phase 3 outcome

**Phase 1: PASS WITH LIMITATIONS.** Baseline and audit documents completed.
**Phase 2: PASS WITH LIMITATIONS.** Fixed the project guide loader path and narrowed tracing. The standalone Next.js production build, focused catalog tests, lint, and TypeScript pass. The combined build remains blocked at Prisma generation by a Windows engine DLL lock.
**Phase 3: PASS WITH LIMITATIONS.** Static route-by-route review is complete and all 18 alerts have evidence-backed dispositions. Two-account runtime isolation remains blocked; do not treat source review as runtime authorization proof.

Current target database identity/schema/ledger, live authentication, integrations, production security posture, and full working-tree intent remain unverified. No migration, cleanup, commit, push, or deployment was performed.
