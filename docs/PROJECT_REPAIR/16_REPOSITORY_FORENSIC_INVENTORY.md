# Repository Forensic Inventory

Date: 2026-12-10. Root: `D:/Mega Project/careerforge-ai-the-placement-tutor`. The status was captured after a successful `git fetch --prune origin`.

## Baseline

- Active branch `codex/careerforge-code-only`, HEAD `b5834f7172e731847f91ebac4d97d9845530209d`, tracking matching remote head.
- 26 modified tracked paths (including the nested worktree gitlink), no staged changes, 178 untracked files when enumerated with `git status --porcelain=v1 -uall`.
- No merge, rebase, cherry-pick, or revert marker found in `.git`.
- The working tree includes large, unique, non-reproducible catalog and reconciliation artifacts. No cleanup was performed.

## Tracked modifications

| Paths | Classification | Evidence / disposition |
|---|---|---|
| `.vscode/tasks.json`, `next.config.mjs` | Required configuration or infrastructure / owner review | Tasks include commands that name production project/branch. Inspect each task before publication. Config changes affect build/runtime; preserved. |
| `package.json`, `package-lock.json`, `skills-lock.json` | Required configuration or infrastructure | Dependency and skill lock changes are required by the prior implementation, but must be reviewed with their complete diff before staging. Preserved. |
| `prisma/seed.mjs`, `scripts/generate-project-learning-guides.mjs`, `scripts/import-career-intelligence.mjs` | Database migration or seed source | Seed/catalog importer implementation; no database execution. Preserved. |
| `prisma/data/projects/projects.json`, `prisma/data/projects/project-learning-guides.v1.json` | Required application source / generated data candidate | Canonical catalog data and guides, 12k+ added lines. Must retain source provenance and review large data before publication. |
| `src/app/api/auth/[...path]/route.ts`, `src/lib/auth.ts`, `src/lib/auth-server.ts`, `tests/integration/neon-auth.spec.ts`, `tests/local/auth-session-contract.spec.ts` | Required application source; test source | Auth SDK migration and its test changes. Static review only in this phase. |
| `src/app/api/profile/route.ts`, `src/app/api/projects/recommendations/route.ts`, `src/app/contact/page.tsx`, `src/app/dashboard/career/page.tsx`, `src/app/dashboard/projects/page.tsx`, `src/app/dashboard/roadmap/page.tsx`, `src/app/dashboard/skills/page.tsx`, `src/lib/project-learning-guide-types.ts` | Required application source | App behavior/UI and catalog integration changes; relevant focused tests/build required before publication. |
| `docs/CAREERFORGE_COMPLETE_PROJECT_CATALOG.md`, `docs/PROJECT_MODULE_IMPLEMENTATION_REPORT.md` | Documentation and project reports | Catalog and module implementation report changes. Large catalog doc; preserve. |
| `.worktrees/next-16.4.6` | Unknown / active worktree | Gitlink is modified. Worktree is detached at `430e435`; contents and purpose must be reviewed before any reset/removal. Preserve. |

## Untracked paths (all 178 files)

| Path family / members | Classification | Evidence / disposition |
|---|---|---|
| `.agents/skills/neon*/**` | Documentation and project reports / owner review | Local Neon skill material. No app import; potentially useful agent guidance. License/provenance and repository policy not established; preserve, do not publish yet. |
| `.vscode/mcp.json`, `.vscode/settings.json` | Required configuration or infrastructure / sensitive review | Editor/MCP configuration may contain machine-specific endpoints or service references. Contents need a secret scan and suitability review; preserve. |
| `'`, `[non-URL` | Unknown | Both are zero-byte files (no extension). No use found from targeted reference search; origin/purpose still unproved. Preserve. |
| `i.str))` | Unknown; explicitly protected | Zero-byte file. Existing project documentation directs preserving it. Preserve. |
| `docs/CAREERFIT_PRODUCTION_SCHEMA_COMPATIBILITY.md`, `docs/CAREERFORGE_COMPLETE_PROJECT_INSPECTION.md`, `docs/PHASE5B_*.md`, `docs/PHASE5C_*.md`, `docs/PHASE5D_*.md`, `docs/PHASE5E*.md`, `docs/PRODUCTION_CAREER_ROLE_SEED_VERIFICATION.md`, `docs/PROJECT_CATALOG_*.md`, `docs/PROJECT_MODULE_UI_VERIFICATION.md`, `docs/PROJECT_REPAIR/00_*.md` through `19_*.md` | Documentation and project reports | Phase evidence and generated owner-review materials. Unique evidence, not disposable; preserve. See individual reports for pending decisions and production gates. |
| `prisma/data/reconciliation/**/*.json`, `**/*.csv` | Database migration or seed source / data evidence | Source manifests, decision registers, evidence and review files. May contain identity/private project data; preserve and inspect before publication. |
| `scripts/build-phase5e*.mjs`, `scripts/finalize-phase5e1-checksums.mjs`, `scripts/phase5b-inspect.mjs`, `scripts/phase5d-inspect.mjs`, `scripts/record-phase5e5-batch-a-decisions.mjs`, `scripts/validate-phase5*.mjs` | Database migration or seed source / tooling | Inspection, evidence construction and validation tools; not shown unused. Review SQL/query safety and outputs before committing. |
| `scripts/phase5b-inspection-result.json`, `scripts/phase5b-readonly-inspection.sql` | Generated artifact / database evidence | Read-only inspection output and SQL. Preserve as evidence; inspect for identifiers and privacy before publication. |
| `src/app/dashboard/projects/[projectKey]/page.tsx`, `src/app/dashboard/projects/project-dashboard.tsx`, `src/lib/project-catalog-filters.ts`, `src/lib/project-guide-catalog-core.ts`, `src/lib/project-guide-service.ts` | Required application source | New project catalog UI/service. Preserve and test; references need static review. |
| `tests/local/career-role-seed.spec.ts`, `tests/local/project-catalog-filters.spec.ts`, `tests/local/project-guide-catalog.spec.ts` | Test source or test fixture | Local regression tests, including deterministic skill ID coverage. Preserve and rerun before publication. |

## Ignored and sensitive surfaces

`.gitignore` excludes `node_modules`, `.next`, `playwright-report`, `test-results`, `out`, `.env`, `.env*.local`, `env.txt`, `*.tsbuildinfo`, `*.lnk`, `powershell.cmd`, and `.neon`. These exclusions do not prove no secret exists in untracked files. Secret contents were not printed. A complete content-based secret scan and ignored build/deployment artifact audit were not completed. No credential file or database dump was identified in the untracked status list.

`git diff --numstat` shows large catalog additions (12,619-line JSON and 12,013-line markdown additions). The three unusual root files were individually statted and are zero bytes; targeted search found `i.str))` referenced in preservation documentation, while no targeted match established a purpose for the other two. None were deleted. No file-by-file import/reference scan across all 178 paths has been completed, so the inventory is a path-and-family classification rather than final publication approval.
