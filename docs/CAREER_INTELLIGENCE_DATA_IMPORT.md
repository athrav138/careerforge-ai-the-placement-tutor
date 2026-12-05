# Career Intelligence — Import Instructions

## Dataset layout (`prisma/data/`)

| File | Contents |
|---|---|
| `skills/skills.json` | Skill master catalogue (~1,390 records; see quality report) |
| `roles/roles.json` | Career roles with inline role-skill mappings |
| `skill-relations/skill-relations.json` | Directed skill relationships |
| `projects/projects.json` | Project catalogue with roles/skills/outcomes |
| `learning-resources/learning-resources.json` | Courses, docs, tutorials |
| `sources/sources.json` | Provenance / license records |

## Commands

```bash
npm run db:career-intel:dry-run   # validate datasets only — NO database writes
npm run db:career-intel           # upsert into DATABASE_URL (idempotent)
npm run db:career-intel -- --batch=my-batch   # custom DatasetImport batch key
```

## Pipeline stages (in `scripts/import-career-intelligence.mjs`)

1. **Load** — read all JSON files.
2. **Validate** — unique keys, required fields, referential integrity (roles→skills, projects→roles/skills, relations→skills, resources→skills), URL format, importance/proficiency ranges. Duplicate skill *names* are merged into `aliases` automatically.
3. **Normalize** — family→domain map; proficiency 1–5→BEGINNER/BASIC/INTERMEDIATE/ADVANCED; importance→ESSENTIAL/IMPORTANT/OPTIONAL; verification status mapped to schema values.
4. **Upsert** — `Skill` by `name`, `CareerRole`/`Project` by `canonicalKey`, `RoleSkill`/`SkillRelation`/`ProjectRole` by compound unique keys, `LearningResource` by `url` lookup, `DataSource` by `name`.
5. **Provenance** — one `DatasetImport` row per entity type per batch with record counts and warning count.

## Safety

- Idempotent: re-running produces no duplicates.
- Never deletes records absent from the files.
- Dry-run performs zero DB writes.
- Import only into dev/test Neon. Production import requires explicit approval after reviewing the dry-run report.
- No credentials are printed by the script.

## Reviewing errors

- `VALIDATION FAILED` lists every referential/range error with the offending key.
- `WARNINGS` lists merged skill names and unmapped optional references (non-fatal).
