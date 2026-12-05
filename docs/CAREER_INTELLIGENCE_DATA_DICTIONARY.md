# Career Intelligence — Data Dictionary

Entities reused from the existing Prisma schema (no duplicate models created).

## Skill
| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| name | String @unique | Canonical display name |
| category | String | e.g. PROGRAMMING_LANGUAGES, AI_ML, CYBERSECURITY |
| description | String? | |
| aliases | String[] | Search aliases; duplicate names merged here by importer |
| isTechnical | Boolean? | |
| parentSkillId | String? | Self-relation `SkillHierarchy` |

## CareerRole
| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| canonicalKey | String @unique | Stable key e.g. `data-scientist` |
| title | String | |
| domain | String | Mapped from career family |
| family | String? | e.g. AI_ML, SOFTWARE_ENGINEERING |
| alternativeTitles | String[] | |
| shortDescription / description | String? | |
| responsibilities | String[] | |
| entryLevelSuitability | String? | ENTRY_LEVEL, JUNIOR, MID, SENIOR |
| experienceLevel | String? | entry/mid/senior |
| requiredSkills | String[] | Denormalized array of Skill IDs |
| source / sourceRef / verifiedAt | | Provenance |

## RoleSkill (role-skill mapping)
| Field | Type | Notes |
|---|---|---|
| careerRoleId + skillId | FK | `@@unique([careerRoleId, skillId])` |
| importance | String | ESSENTIAL / IMPORTANT / OPTIONAL |
| requiredProficiency | String | BEGINNER / BASIC / INTERMEDIATE / ADVANCED |
| mandatory | Boolean | |
| reason / source / confidence / verifiedAt | | Evidence metadata |

## SkillRelation
| Field | Type | Notes |
|---|---|---|
| fromSkillId, toSkillId | FK → Skill | |
| type | String | PREREQUISITE / RELATED / ALTERNATIVE / EXTENSION / COMPLEMENTARY |
| `@@unique([fromSkillId, toSkillId, type])` | | Idempotent upsert key |

## Project
| Field | Type | Notes |
|---|---|---|
| canonicalKey | String @unique | |
| title, description, shortDescription | | |
| difficulty | String | BEGINNER / INTERMEDIATE / ADVANCED / EXPERT |
| domain, category | String? | |
| technologies | String[] | Display names |
| requiredSkills | String[] | Skill IDs |
| prerequisiteSkillIds | String[] | Skill IDs |
| learningOutcomes | String[] | |
| estimatedDuration | Int? | hours |
| portfolioValue | String? | 1–5 as string |
| careerRoleId | FK? | Primary target role |
| verificationStatus | String? | CURATED_CONCEPT / VERIFIED_EXTERNAL / UNVERIFIED |
| source | String? | |

## ProjectRole
`@@unique([projectId, careerRoleId])`, `isPrimary` flag.

## LearningResource
| Field | Type | Notes |
|---|---|---|
| title, provider, url | | url used for idempotent matching |
| type | String | COURSE / DOCUMENTATION / TUTORIAL / ARTICLE / BOOK |
| difficulty, durationMinutes, language, isFree | | |
| outcomes | String[] | |
| skills | m-n → Skill | Implicit join `_LearningResourceToSkill` |
| verificationStatus, lastVerifiedAt, source | | |

## DataSource / DatasetImport
- `DataSource`: name @unique, url, license, attribution, notes.
- `DatasetImport`: entityType, batchKey, dryRun, recordCount, status, details(Json), dataSourceId.

## Proficiency scale mapping (importer)
Dataset proficiency 1–5 → BEGINNER(1), BASIC(2), INTERMEDIATE(3), ADVANCED(4–5).
Importance 1–5 → OPTIONAL(≤2), IMPORTANT(3–4), ESSENTIAL(5).
