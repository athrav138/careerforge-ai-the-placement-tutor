# Project Content Quality Audit

## Scope and evidence

This audit is local and file-based. Its input is `prisma/data/projects/projects.json`, the canonical role and skill JSON files, and `prisma/data/projects/project-learning-guides.v1.json`. No database connection, Prisma Client initialization, migration, or seed operation was performed.

| Measure | Result |
|---|---:|
| Canonical roles in local catalog | 69 |
| Canonical skills | 496 |
| Project records retained | 179 |
| Existing project-role links retained | 399 |
| Role/difficulty cells covered | 207/207 |
| Learning guides | 179/179 |
| Role/difficulty cells with multiple retained project links | 78 |

The 207 coverage cells mean 69 roles multiplied by three levels; they are not a target project count. The local catalog retains the 121 existing projects and 58 added role coverage concepts. The five production-only roles reported previously are out of scope because their live identity/catalog was not verified.

## Completeness checks

The offline validator checks each guide for a 150–250 word overview, 5–8 objectives, 6–10 phases with task/output/completion fields, known canonical skill IDs, a rubric totaling 100, and five interview questions. It also checks one guide per stable project key, a valid primary role, and positive integer project estimates. `robotics-simulation` had the invalid value `"senior"` in `estimatedHours`; it was corrected to 60 hours so the source field matches its meaning and importer type.

## Difficulty progression and coverage

Each local role has at least one Beginner, Intermediate and Advanced project. Difficulty labels and role links are preserved as authored; no difficulty was changed to manipulate counts. A structural coverage pass does not prove that every project's actual technical complexity is pedagogically calibrated. The newly generated coverage concepts still need expert review against the corresponding role expectations and student prerequisites.

The request for exactly one project per role/difficulty combination cannot be reconciled with preserving the 179 project records and all 399 existing project-role links: 78 combinations have multiple project links. This audit preserves the projects and links and treats complete coverage as the invariant. It does not delete or reassign existing relationships.

## Skill mapping

Guide skill IDs are drawn from the 496-key local canonical skill catalog and checked by the importer dry-run and local tests. Each guide records a reason and a phase in which the mapped skill can be practiced. Project-skill tags in the source remain unchanged. This confirms referential integrity, not the instructional quality of every reason; role experts should review whether each tagged skill has enough authentic practice in the project scope.

## Content quality limitations

The generated guide source is intentionally transparent: it combines each project's title, source description, role, canonical skills, outcomes and category with a reusable instructional framework. It provides a complete structured starting guide, but the seven-step roadmap and placement question set are reused. Rubrics are tailored by project category and primary mapped skills, yet retain common assessment dimensions. As a result, this is a **structural completeness pass**, not a claim that 179 independently authored, domain-specific curricula have received human expert review. In particular, roadmap tasks and rubric weights/evidence should be reviewed for domain-specific work (for example, model evaluation, threat modeling, embedded hardware validation or analytics governance) before presenting the catalog as expert-authored instruction.

The guide catalog and generated catalog document should be reviewed together. Source project descriptions and outcomes are retained in each guide's `qualityNotes` for traceability. Resume bullets intentionally avoid fabricated performance or impact numbers; students must replace them with measured evidence.

## Release boundary

No Neon identity, schema compatibility, migration ledger, or production data was inspected. No database was written. This audit does not authorize a seed/import, migration, push, or deployment.
