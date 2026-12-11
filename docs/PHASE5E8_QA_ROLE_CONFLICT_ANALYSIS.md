# Phase 5E.8 — QA Engineer / Software Test Engineer conflict analysis

**Finding: CONFLICTING_EVIDENCE; identity remains inconclusive.** The offline evidence does not establish that the two production roles are duplicates, nor that they are distinct concepts. Do not merge the roles, map both to one canonical role, rename either, or delete either based on this material.

## Production snapshot evidence

The Phase 5D read-only snapshot has two separate CareerRole IDs and titles:

| Production ID | Title | Domain | Normalized description SHA-256 | Role-skill rows |
| --- | --- | --- | --- | ---: |
| `seed-qa-engineer` | QA Engineer | Testing & Quality Assurance | `904a8aec0617769571a1e62241a1a9c714c01cab829763810aca2daa47544dcb` | 9 |
| `seed-software-test-engineer` | Software Test Engineer | Testing & Quality Assurance | `904a8aec0617769571a1e62241a1a9c714c01cab829763810aca2daa47544dcb` | 9 |

The Phase 5D manifest captured only a hash, not source description text. Therefore, the matching digest shows that the inspected descriptions normalized to the same content, but the words and any scope nuance cannot be examined here. The Phase 5E records explicitly mark both raw descriptions unavailable.

Both production roles have the same nine existing Skill IDs and labels: Manual Testing, Documentation, Test Case Design, Automation Testing, Selenium, Communication, QA Methodologies, Debugging, and API Testing. Each role has nine distinct role-skill rows; all are classified `FULLY_MAPPABLE` to the same nine canonical skill keys. The offline snapshot reports zero projects-as-primary, CareerAnalysis, SkillGap, StudentTargetProfile, and ResumeTarget references for each role. These counts do not enumerate all possible application or historical references outside that manifest.

## Canonical catalog evidence

The canonical catalog at `prisma/data/roles/roles.json` defines both:

- `qa-engineer` — title QA Engineer, description “Ensures software quality through testing and validation.” Responsibilities: design and execute tests, automate test suites, report defects.
- `software-test-engineer` — title Software Test Engineer, same description and responsibilities, with alternate titles `Test Engineer` and `QA Engineer`.

This creates a direct taxonomy collision: `QA Engineer` is both a standalone canonical key/title and an alternate title for `software-test-engineer`.

Both canonical records use the same nine skill keys, but attributes differ:

| Skill | QA Engineer proficiency / mandatory | Software Test Engineer proficiency / mandatory |
| --- | --- | --- |
| Manual Testing | 3 / true | 4 / true |
| Debugging | 2 / true | 3 / true |
| Documentation | 3 / true | 3 / false |
| Communication | 3 / true | 3 / false |

The other five listed skills have matching proficiency and mandatory values. These are canonical catalog distinctions; the production snapshot does not preserve those per-role attributes in the role-skill join rows, so they do not prove the source production roles were designed to differ in the same way.

## Interpretation

Evidence consistent with a duplicate or alias relationship includes the identical normalized description hash, identical production Skill IDs/labels and key set, same domain, identical canonical descriptions/responsibilities, and the `QA Engineer` canonical alternate title on Software Test Engineer.

Evidence consistent with two intended identities includes distinct production role IDs and titles, separate canonical keys, and different canonical skill attribute values. But the difference is not corroborated by distinct production descriptions or role-specific production relationships in the available snapshot.

The most supportable conclusion is **inconclusive, with a real canonical taxonomy conflict**. Do not select either interpretation without original source context. The owner decision enum has no alias/merge operation, and this audit does not authorize adding one.

## Evidence required

Request an owner-provided, read-only export scoped to these two CareerRole IDs that includes:

1. Exact `description` text and an export timestamp/source identifier.
2. Original category/domain and any role scope, objective, or responsibility fields.
3. Exact role-skill pairs with original Skill IDs/labels and any attributes stored on the relation.
4. Any source-system audit or seed provenance explaining whether one title was intended as an alias, duplicate, or separate role.
5. Relevant foreign-key/reference counts, with sensitive student attributes omitted or pseudonymized.

Until that evidence is reviewed, preserve both production IDs and all 18 role-skill rows. Do not change canonical mappings, aliases, relationships, or the records themselves.
