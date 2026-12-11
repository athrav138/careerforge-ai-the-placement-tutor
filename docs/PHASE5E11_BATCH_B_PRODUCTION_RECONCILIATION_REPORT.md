# Phase 5E.11 — Batch B production export reconciliation

**Result: reconciled, owner review still required.** The supplied archive is a read-only export from the connected Neon production database. All six role IDs and all 51 role-skill pairs reconcile exactly to the Phase 5E.10 register; six aggregate downstream-reference rows are present. No unmatched or duplicate role-skill pairs were found. No production data or owner decisions were changed.

## Export verification

- Artifact: `docs/phase5e9_batch_b_production_export.zip`
- SHA-256: `C9927B8C0B4FF63A89F60AE3B1A4D1D9B18177C9C106FE9712C76338857F230C`
- Exported at: `2026-12-10T16:32:47.433Z`
- Target reported by export: Neon project `CareerForge-AI` (`frosty-star-74114153`), branch `production` (`br-wild-violet-axlka2p6`), database `neondb`, schema `public`.
- Execution metadata says connected Neon `run_sql`, SELECT statements only, no writes or schema changes. The package contains JSON, CareerRole CSV, RoleSkill CSV, and aggregate-reference CSV. The JSON and CSV counts and key sets were compared.
- Counts verified: **6 CareerRoles; 51 RoleSkill rows; 51 legacy relationship rows; 51 matched pairs; 0 unmatched pairs; 0 duplicate pairs; 6 aggregate downstream-reference records.** Each of the six aggregate rows has zero in every exported downstream-reference count.

## Reconciled production roles

| Production ID | Domain | Actual production description | CareerRole `source` / `sourceRef` / `verifiedAt` | Links | Revised role assessment |
|---|---|---|---|---:|---|
| `seed-network-administrator` | Networking & Systems | “Designs, configures and maintains network infrastructure.” | NULL / NULL / NULL | 10 | PARTIAL; distinct operational emphasis is plausible, but compare with Network Engineer and obtain owner rationale. |
| `seed-network-engineer` | Networking & Systems | “Designs, configures, and maintains network infrastructure.” | NULL / NULL / NULL | 10 | CONFLICTING; description differs from Network Administrator only by punctuation, and links overlap exactly; this is evidence of overlap, not an identity decision. |
| `seed-qa-engineer` | Testing & Quality Assurance | “Ensures software quality through testing and validation.” | NULL / NULL / NULL | 9 | CONFLICTING; description and skill IDs match Software Test Engineer exactly; source distinction is unavailable. |
| `seed-software-test-engineer` | Testing & Quality Assurance | “Ensures software quality through testing and validation.” | NULL / NULL / NULL | 9 | CONFLICTING; same reason as QA Engineer. |
| `seed-system-architect` | Software Engineering | “Designs high-level system architecture and technical strategy.” | NULL / NULL / NULL | 7 | PARTIAL; description supports the broad candidate scope, but there is no production taxonomy provenance or verified link rationale. |
| `seed-technical-writer` | Professional Skills | “Creates technical documentation and content.” | NULL / NULL / NULL | 6 | PARTIAL; description aligns with broad writing/documentation work, but production provenance and link rationale are absent. |

All six CareerRole rows have NULL `canonicalKey`, `family`, `shortDescription`, `entryLevelSuitability`, `experienceLevel`, `source`, `sourceRef`, and `verifiedAt`; `alternativeTitles` and `responsibilities` are empty. No source rationale is present for the QA pair.

## Relationship data and assessment method

The updated [CSV register](../prisma/data/reconciliation/phase5e10-batch-b-authoritative-evidence.csv) and [JSON register](../prisma/data/reconciliation/phase5e10-batch-b-authoritative-evidence.json) preserve the Phase 5E.10 external classification in `phase5e10_original_evidence_quality` (and retain its original `evidence_quality` field). They separately record revised overall assessment and rationale, plus each actual production field for every original role-skill pair.

Across all 51 RoleSkill rows, the exported values are: `source=LEGACY_ROLE_MAPPING_UNVERIFIED`, `confidence=0.0`, `verifiedAt=NULL`, `requiredProficiency=BASIC`, `importance=IMPORTANT`, `mandatory=false`, `requiredScore=40`, `reason=NULL`, and `legacyRelationPresent=true`. The legacy relation match is recorded but is explicitly not treated as independent verification. No mapping becomes VERIFIED merely because it exists in both tables. Role provenance fields are NULL, and no `DataSource` or `DatasetImport` rows exist in the queried database. Skill descriptions are NULL in all queried rows.

The Phase 5E.10 external grades remain intact: **10 VERIFIED, 8 PARTIAL, 28 CONFLICTING, 5 NO_EVIDENCE**. The revised overall row assessments are **18 PARTIAL, 28 CONFLICTING, 5 NO_EVIDENCE, 0 VERIFIED**. The 10 externally supported rows are revised to PARTIAL overall because the actual RoleSkill provenance is explicitly unverified, confidence is zero, and verification timestamp/reason are NULL. The 28 conflicts remain conflicting because the export shows material role overlap and does not contain source rationale. The five no-evidence rows remain no-evidence: a stored relation and matching legacy link cannot establish occupational support. Every revised row has an explicit rationale in the register.

### Pair-specific findings

- **QA Engineer / Software Test Engineer:** production descriptions and domains are identical; the same nine Skill IDs and all relationship attributes are present for both. Exported `qaVsSoftwareTestComparison` says descriptions are identical, reports zero QA-only and Software-Test-only skills, and gives `sourceRationale=NOT_AVAILABLE_IN_SOURCE`. O*NET 15-1253.00 lists both titles within “Software Quality Assurance Analysts and Testers.” These facts document overlap but do not establish whether the source intended distinct specialties or duplicate records. Both remain CONFLICTING and pending joint owner review.
- **Network Administrator / Network Engineer:** the two production descriptions differ only by a comma, and both use the same ten Skill IDs with the same exported relationship attributes. O*NET includes Network Engineer among reported titles for both network/system administrator and network architect occupations, while the duties span administration/monitoring and network design/planning. The production data therefore establishes overlapping wording and links, but not the intended responsibility boundary. Both roles remain unresolved; the Network Engineer relationship rows remain CONFLICTING for role-specific attribution. No merge or mapping inference is made.

## Owner decisions, validation, and next action

- All 51 updated register rows retain `owner_decision=PENDING`; no owner decision was approved or changed.
- `node scripts/validate-phase5e5-batch-a-decisions.mjs` — **PASS**: 25/25 valid, 0 invalid, all 25 remain `DEFER_REVIEW`, and the broader register remains pending.
- Reconciliation checks — **PASS**: JSON export counts, CSV export counts, exact six role IDs, exact 51 unique pairs, skill labels, actual relationship attributes, and six aggregate rows verified; no differences found between JSON and CSV values for the reconciled relationships.
- No migrations, seeds, writes, cleanup, or application changes were performed.
- Evidence is **ready for owner review**, with the Phase 5E.9 production values now available. Owner review is still needed for the QA distinction, the network-role boundary, and any proposed mapping or attribute decisions. Preserve all IDs/links until those decisions are explicit.
- **Phase 5F remains blocked** until the required owner decisions are recorded. This report does not start Phase 5F.
