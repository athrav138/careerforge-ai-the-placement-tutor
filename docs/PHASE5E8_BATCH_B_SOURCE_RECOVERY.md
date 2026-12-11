# Phase 5E.8 — Batch B source description recovery

**Result: PASS WITH LIMITATIONS**  
**Scope:** Offline repository and nested workspace artifact search; no live database or external search.  
**Candidates inspected:** 6.

## Findings

No raw production CareerRole description was recovered for any candidate. Phase 5D captured SHA-256 hashes of normalized production descriptions, but did not persist their text. The Phase 5D mapping report explicitly says descriptions are represented by digests. The Phase 5E role decisions likewise set `productionDescriptionAvailable: false` for all six.

The evidence package does preserve production IDs, titles, domains, description hashes, existing skill IDs and labels, relationship counts, and selected downstream counts from the read-only snapshot. It does not include production objectives, learning outcomes, or raw role descriptions. Difficulty and estimated hours are not CareerRole fields in these manifests.

The canonical catalog provides descriptions, responsibilities, skill metadata, families, and (for some roles) alternate titles. These are **canonical catalog values**, not recovered production values, and are kept separate in the evidence matrix. No original description has been reconstructed from a title or canonical text.

## Offline sources searched

| Source | Search / review | Finding and provenance |
| --- | --- | --- |
| Exact candidate IDs across repository files | Search for the six stable production IDs, including hidden/non-ignored files while excluding dependency/build trees | IDs occur in Phase 5D/5E evidence and the Phase 5E.6/5E.7 review material. No independent export or raw record artifact was found. |
| `prisma/data/reconciliation/phase5d-roles.json` | Candidate rows 51, 52, 59, 68, 71, 72 under `productionRecords` | Read-only production snapshot. Contains ID, title, domain, normalized description SHA-256, skills, relationship counts and mapping evidence; does not contain the description text. |
| `prisma/data/reconciliation/phase5e-role-decisions.json` | Candidate decision records 51, 52, 59, 68, 71, 72 | Derived owner-review manifest; each has `productionDescriptionAvailable: false`; not an independent source of raw description. |
| `prisma/data/reconciliation/phase5e-role-skill-decisions.json` | Filtered by each production role ID | Source snapshot relationship rows provide skill IDs, labels, proposed skill keys, and pair-level classifications. These are evidence for relationship coverage, not descriptions. |
| `prisma/data/roles/roles.json` | Canonical keys in the matrix; e.g. `qa-engineer` at line 1511 and `software-test-engineer` at line 6182 | Current canonical catalog, not a production export or historical production fixture. Contains canonical descriptions/responsibilities and skill metadata. |
| `prisma/seed.mjs` | Legacy role-to-skill and domain maps (e.g. Network Engineer around lines 40 and 77) | Legacy seed fixture. It contains some role labels, skill lists and domains, but no original production CareerRole description. It is not treated as production identity evidence. |
| `docs/PHASE5D_PRODUCTION_ROLE_MAPPING.md` | Role mapping report | Explicitly says descriptions in its manifest are represented by digests; proposals only, owner review required. |
| `scripts/phase5d-inspect.mjs` | Description serialization at lines 457 and 518 | Hashes normalized row description into `productionDescriptionSha256`; the generated manifest field is the digest, not the raw value. |
| Generated project catalog and project-learning guides | Candidate role title search | Contains project context and generated learning-guide wording that mentions role titles. Not a CareerRole production export; excluded as description evidence. |
| Backup/export/snapshot file inventory | Hidden/non-ignored file listing filtered for backup, export, snapshot, archive, `.bak`, and `.dump` names | No separate candidate production export, backup, or archived role snapshot was found in the repository. Migrations and reports are not row-level backups. |
| `.worktrees/next-16.4.6` | Target-ID search under `prisma`, `docs`, and `scripts`, excluding dependencies/build output | No candidate IDs found. Its unrelated `node_modules`, `.next`, and `.env` were not opened or searched for credentials. |

No external web search was used. No environment files or credentials were opened. The file inventory is limited to available workspace artifacts; it does not prove that no owner-held export or backup exists elsewhere.

## Evidence classification and readiness

The matrix distinguishes production snapshot values from canonical catalog values. All six descriptions are `NOT_RECOVERED`. Evidence grades remain four `PARTIAL_EVIDENCE` and two `CONFLICTING_EVIDENCE` (the QA pair). No candidate is ready for an identity decision. Obtain a scoped, owner-provided production export containing CareerRole IDs, original descriptions, domains, and the exact role-skill rows; include source timestamp and provenance. For the QA pair, include both original descriptions and any source taxonomy note explaining their separate identities and skill metadata.

The full pair-level conflict analysis is in [`PHASE5E8_QA_ROLE_CONFLICT_ANALYSIS.md`](PHASE5E8_QA_ROLE_CONFLICT_ANALYSIS.md); per-candidate paths, pointers, hashes, skill IDs, and metadata are in [`PHASE5E8_BATCH_B_EVIDENCE_MATRIX.csv`](PHASE5E8_BATCH_B_EVIDENCE_MATRIX.csv).

## Safety

No production or other database connection, SQL, migration, seed command, write, owner decision, reconciliation, production data change, or push occurred. Historical manifests, the Batch A register and worksheet were left untouched. Phase 5F remains blocked.
