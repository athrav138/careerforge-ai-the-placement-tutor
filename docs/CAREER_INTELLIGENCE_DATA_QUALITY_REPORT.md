# Career Intelligence — Data Quality Report

Generated from `prisma/data/` dry-run validation (2026-12-04, post-curation). Counts are dataset records, **not** live DB rows.

## Totals

| Entity | Count | Target | Status |
|---|---|---|---|
| Career roles | 69 | 40–60 | OK (slightly above target; near-synonym titles retained as distinct roles) |
| Skills | 496 | 150–250 | ABOVE TARGET — consolidated from 1,391; further curation recommended |
| Canonical skills | 496 | — | 1 duplicate name (AWS S3) merged to alias |
| Role-skill mappings | 829 | — | OK |
| Skill relations | 70 | — | OK |
| Projects | 121 | 80–120 | OK (at upper bound) |
| Project-role links | 208 | — | OK |
| Learning resources | 37 | — | OK |
| Data sources | 14 curated + 1 KB record | — | OK |

## Career families covered
SOFTWARE_ENGINEERING, DATA_ANALYTICS, DATA_SCIENCE, DATA_ENGINEERING, AI_ML, CYBERSECURITY, CLOUD_DEVOPS, TESTING_QA, NETWORKING, PROFESSIONAL, EMERGING_TECHNOLOGIES.

## Automated checks (`tests/local/career-intelligence-data.spec.ts` — 9 tests, all pass)
- Unique skill/role/project keys ✔
- All role→skill and project→role/skill references resolve ✔
- Importance/proficiency within 1–5 ✔
- Skill relation types valid (REQUIRES/RELATED_TO → PREREQUISITE/RELATED) ✔
- Resource URLs parse as valid URLs ✔
- Data source keys unique ✔
- Duplicate skill names limited to known merge list ✔

## Importer dry-run
`node scripts/import-career-intelligence.mjs --dry-run` → validation passed, 0 errors, 1 warning (AWS S3 name merge).

## Curation performed (2026-12-04)
- Skills consolidated 1,391 → 496 canonical entries (936 granular/vendor-SKU/duplicate-concept entries removed via `scripts/curated-skill-keys.json` keep-list + referenced-key union).
- Roles expanded 28 → 69 via `scripts/expand-career-data.mjs` (family templates + per-role extras; explicit JSON output).
- Projects expanded 47 → 121 via the same generator.
- New skills added for mobile/cloud/AI tooling referenced by expanded roles (Firebase, Jetpack Compose, Solidity, MLflow, etc.).

## Known issues / gaps
1. **Skill catalogue still above target** (496 vs 150–250): all entries are now canonical/curated, but a further consolidation pass (merging tool-level entries into parent skills) is recommended before production import.
2. **Roles slightly above target** (69 vs 40–60): near-synonym titles (e.g., Security Analyst vs Cybersecurity Analyst, Flutter Developer vs Mobile Developer) retained as distinct canonical roles pending synonym review.
3. **Role-skill mappings generated from family templates** — mappings are explicit in JSON but were produced by template + per-role overrides; a domain-expert review pass is recommended.
4. **Skill relations thin** (70 edges): covers core prerequisites only; expansion needed for the enlarged skill set.
5. **No external occupational data imported**: O*NET/ESCO/job-posting integration pending — role mappings are expert-curated.
6. **Prisma migration not applied** — no live DB access; schema changes exist as migration SQL only.
7. **Module integration (Phase 7) not yet done** — services still read seeded data; knowledge base is not yet consumed by Career Analysis/Skill Gap/Roadmap/Project Recommendation.
8. `src/app/dashboard/skills/page.tsx` has pre-existing TypeScript errors unrelated to this work.
