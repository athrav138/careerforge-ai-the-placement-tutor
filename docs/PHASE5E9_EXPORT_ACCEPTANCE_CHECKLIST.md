# Phase 5E.9 — Export acceptance checklist

Do not begin identity decisions until each applicable item is checked against the owner-provided files.

## Record coverage and provenance

- [ ] Exactly these six CareerRole IDs are present, with no substituted IDs: `seed-network-administrator`, `seed-network-engineer`, `seed-qa-engineer`, `seed-software-test-engineer`, `seed-system-architect`, `seed-technical-writer`.
- [ ] Each role has the original full description, or an explicit SQL `NULL`/`NOT_AVAILABLE_IN_SOURCE` result. A canonical description is not accepted as the production description.
- [ ] Original role name, domain/category, ID, and created/updated timestamps are included.
- [ ] Source/provenance/taxonomy fields are included when present. For absent fields, schema capability results or explicit `NOT_AVAILABLE_IN_SOURCE` markers are supplied.
- [ ] Export provenance states Console-visible project identity, branch name and ID, database name, export timestamp/time zone, operator confirmation, and query file/version. No secrets or connection details are present.

## Skills, relationships, and references

- [ ] All linked original Skill IDs are preserved; linked Skill names and categories are present.
- [ ] Skill descriptions and related source fields are included when present; otherwise explicitly marked unavailable.
- [ ] Every role-skill relationship is represented once and linked by the original IDs.
- [ ] Relationship attributes and timestamps are included when the source schema has them; absent attributes are marked unavailable based on the schema capability query.
- [ ] Aggregate direct reference counts are supplied per role for each available requested relation, including StudentProfile target, CareerAnalysis, CareerRecommendation, SkillGap, LearningRoadmap, Resume target, InterviewQuestion, Project/ProjectRole and any documented project recommendations.
- [ ] Missing relationship tables/columns have an explicit `NOT_AVAILABLE_IN_SOURCE` marker; missing counts are not silently treated as zero.
- [ ] No student IDs, names, emails, resume text, file paths, aptitude answers, recommendation explanations, or other unrelated personal data are included.

## QA Engineer / Software Test Engineer joint review

- [ ] Both records appear together with original descriptions, domains, Skill IDs/labels, and metadata.
- [ ] The source contains a taxonomy/seed explanation for their intended distinction, or explicitly records `NOT_AVAILABLE_IN_SOURCE`.
- [ ] Matching descriptions or skills are not treated alone as proof of duplicate identity.
- [ ] No record ID, relationship, title, or canonical assignment was changed during export.

## Review status

- [ ] Export files are stored in the designated evidence folder without modifying historical manifests, owner decisions, or Batch A files.
- [ ] Each export file can be traced to a specific SQL result set and the recorded export provenance.
- [ ] An independent evidence audit has been completed before preparing owner decisions.
- [ ] Export execution by the owner is not represented as Phase 5F authorization.
