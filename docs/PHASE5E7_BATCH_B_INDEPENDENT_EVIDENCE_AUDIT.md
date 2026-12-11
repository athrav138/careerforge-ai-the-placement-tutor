# Phase 5E.7 — Batch B independent evidence audit

**Result: PASS WITH LIMITATIONS**  
**Audit scope:** Offline manifests and canonical repository data only; no database access.  
**Conclusion:** Six candidates and their canonical keys are traceable, but none has independently reviewable raw production description text. Four have partial evidence; the QA Engineer / Software Test Engineer pair has conflicting semantic evidence. No candidate is ready for a mapping decision on this package alone.

## Method and source set

Compared each Batch B row with its Phase 5E CareerRole decision, corresponding Phase 5D role record and description hash, Phase 5E role-skill relationship rows, and canonical `prisma/data/roles/roles.json` entry. The same original production role ID and all existing linked skill IDs were checked. Source decision records set `productionDescriptionAvailable` to `false` for all six.

The Phase 5E role records report `EXACT_MATCH`, `HIGH`, exact normalized title, deterministic seed ID agreement, normalized description agreement, and an equal role-skill key set. Those are source-manifest assertions. This audit independently verified the IDs, titles, keys, recorded hashes, relationship row counts, canonical skill-key sets, and available canonical descriptions. It could not independently verify production raw descriptions or the historic live records because those are not in the offline evidence package.

## Candidate findings

### 1. Network Administrator — `seed-network-administrator`

- **Proposed canonical:** `network-administrator` / Network Administrator; family `NETWORKING`; production domain `Networking & Systems`.
- **Evidence available:** Phase 5E record 51 and Phase 5D role row 51 have matching stable IDs/titles and a single canonical candidate. Phase 5D normalized description hash is `2aa6bf931d894ef682e17c8acf51ede6598bcd823bf46e123f8ebda644dec1bd`. Canonical description: “Designs, configures and maintains network infrastructure.” Ten source role-skill rows map to ten canonical keys; each is classified `FULLY_MAPPABLE`. Phase 5D reports 0 primary-project, career-analysis, skill-gap, student-target-profile, and resume-target references.
- **Evidence against / weakness:** Raw production description is unavailable. The same ten skill names/keys occur for Network Engineer. The canonical description is close to that role's, and its skill mandatory metadata differs (notably Documentation is optional here and mandatory for Network Engineer).
- **Risk:** Treating shared skills as proof of duplicate identity could collapse two intended role scopes or change their downstream role references. Any mapping must preserve the original role ID and all ten relationship rows.
- **Classification:** `PARTIAL_EVIDENCE`.
- **Owner-review readiness:** Not ready for an identity decision until the raw production description and domain/scope distinction are independently reviewed. Owner may later consider a defer/retain label based on the fuller evidence.
- **Recommended next action:** Retrieve authorized source text or an auditable source snapshot; compare Network Administrator scope with Network Engineer and document why role-skill mandatory/proficiency metadata differs. Recommendation only; no decision recorded.

### 2. Network Engineer — `seed-network-engineer`

- **Proposed canonical:** `network-engineer` / Network Engineer; family `NETWORKING`; production domain `Networking & Systems`.
- **Evidence available:** Phase 5E record 52 and Phase 5D role row 52 report exact title/ID and one canonical candidate. Phase 5D normalized description hash is `47abde399398a5f417018227f1cbfff1ed2bcbeacadc8371232c7f9d1bae1a6c`. Canonical description: “Designs, configures, and maintains network infrastructure.” Ten source role-skill rows map to ten canonical keys and are all `FULLY_MAPPABLE`. The source manifest reports zero project/analysis/gap/student-target/resume-target references.
- **Evidence against / weakness:** Raw production description is unavailable. Its ten skill keys are exactly the Network Administrator set. Canonical descriptions differ only by punctuation; skill metadata differs for Documentation mandatory status.
- **Risk:** Shared skill sets and nearly identical descriptions could mask a duplicate, an intentional adjacent role, or a taxonomy distinction. The available evidence cannot choose among these explanations.
- **Classification:** `PARTIAL_EVIDENCE`.
- **Owner-review readiness:** Not ready for a mapping/retention identity decision until raw source text and intended role boundary are reviewed.
- **Recommended next action:** Obtain the source description and role-scope definition; review jointly with Network Administrator. Preserve ID and ten links pending a separately approved plan.

### 3. QA Engineer — `seed-qa-engineer`

- **Proposed canonical:** `qa-engineer` / QA Engineer; family `TESTING_QA`; production domain `Testing & Quality Assurance`.
- **Evidence available:** Phase 5E record 59 / Phase 5D role row 59; exact normalized title and stable ID; one canonical candidate. Phase 5D hash: `904a8aec0617769571a1e62241a1a9c714c01cab829763810aca2daa47544dcb`. Canonical description: “Ensures software quality through testing and validation.” Nine role-skill rows map to the nine canonical keys and are `FULLY_MAPPABLE`. Listed downstream counts are zero outside those links.
- **Evidence against / conflict:** Software Test Engineer has the same Phase 5D normalized description hash, same canonical description, and identical nine skill keys. Canonical title/key differs, while role-skill metadata is not identical: for example, Manual Testing proficiency is 3 vs 4; Documentation mandatory is true vs false; Communication mandatory is true vs false. Raw production description is unavailable for both.
- **Risk:** Approving two separate canonical identities may preserve a duplicate semantic concept; merging/aliasing them could erase an intended scope distinction and is not represented in the owner-decision enum. Relationship attributes and existing IDs must not be overwritten based on this evidence.
- **Classification:** `CONFLICTING_EVIDENCE` (pair-level semantic collision).
- **Owner-review readiness:** Not ready for an individual decision. Requires joint taxonomy review and raw source descriptions first.
- **Recommended next action:** Obtain both original descriptions and the taxonomy rationale for the separate titles and their skill metadata. Keep both IDs and nine links unchanged.

### 4. Software Test Engineer — `seed-software-test-engineer`

- **Proposed canonical:** `software-test-engineer` / Software Test Engineer; family `TESTING_QA`; production domain `Testing & Quality Assurance`.
- **Evidence available:** Phase 5E record 68 / Phase 5D role row 68; exact normalized title and stable ID; one canonical candidate. The normalized description hash is the same `904a8aec0617769571a1e62241a1a9c714c01cab829763810aca2daa47544dcb`. Canonical description and nine role-skill keys match QA Engineer. All nine relationship rows are `FULLY_MAPPABLE`; listed downstream counts are zero outside those links.
- **Evidence against / conflict:** The identical description and skill key set make this candidate semantically indistinguishable from QA Engineer in available text. Per-role proficiency/mandatory metadata differs. The raw production description is unavailable, so a scope distinction cannot be checked.
- **Risk:** Same as the QA Engineer candidate: separate mappings may preserve duplicate concepts; collapsing could lose intentional role scope and relationship metadata. No alias/merge operation is authorized or expressible here.
- **Classification:** `CONFLICTING_EVIDENCE` (pair-level semantic collision).
- **Owner-review readiness:** Not ready for an individual decision; review jointly with QA Engineer after obtaining raw source descriptions and taxonomy rationale.
- **Recommended next action:** Obtain both original descriptions and rationale for the different roles/skill metadata; keep this ID and all nine links unchanged.

### 5. System Architect — `seed-system-architect`

- **Proposed canonical:** `system-architect` / System Architect; family `SOFTWARE_ENGINEERING`; production domain `Software Engineering`.
- **Evidence available:** Phase 5E record 71 / Phase 5D role row 71; exact normalized title and stable ID; one canonical candidate. Normalized description hash: `9bdf08b11173236e91e6c7d05ab7f9dfba2c67fa0ae6de410aa3e3fac7896589`. Canonical description: “Designs high-level system architecture and technical strategy.” Seven source role-skill rows map to the seven canonical keys, all `FULLY_MAPPABLE`. Listed project/analysis/gap/student-target/resume-target counts are zero.
- **Evidence against / weakness:** Raw production description is unavailable; title and hash cannot replace review of the source text. Current manifests do not show another exact competing candidate, but that alone does not prove identity.
- **Risk:** A mistaken mapping could affect the role ID and seven skill links; preserve the original ID and links.
- **Classification:** `PARTIAL_EVIDENCE`.
- **Owner-review readiness:** Not ready for an identity decision until production description is available and role scope is checked.
- **Recommended next action:** Obtain the source description or an auditable snapshot and verify it directly against the canonical description before owner review.

### 6. Technical Writer — `seed-technical-writer`

- **Proposed canonical:** `technical-writer` / Technical Writer; family `PROFESSIONAL`; production domain `Professional Skills`.
- **Evidence available:** Phase 5E record 72 / Phase 5D role row 72; exact normalized title and stable ID; one canonical candidate. Normalized description hash: `75cc6a6ccce50d742dc0b58f54b706ab6078e2fb40ee90ccce6c1cc9d1007c31`. Canonical description: “Creates technical documentation and content.” Six source role-skill rows map to six canonical keys and are `FULLY_MAPPABLE`. Listed project/analysis/gap/student-target/resume-target counts are zero.
- **Evidence against / weakness:** Raw production description is unavailable. Exact title/key and matching hash claim are promising but cannot be inspected against the source description.
- **Risk:** An incorrect identity could affect the role ID and six skill links. Preserve them until a reviewed plan exists.
- **Classification:** `PARTIAL_EVIDENCE`.
- **Owner-review readiness:** Not ready for an identity decision until raw production text and scope are independently checked.
- **Recommended next action:** Retrieve the authorized production description or source snapshot and compare it with the canonical description before owner review.

## Batch A boundary check

The Phase 5E.5 validator confirms 25/25 original Batch A IDs remain `DEFER_REVIEW`, each with a rationale and source-allowed value. None of the six Batch B IDs overlaps those 25. No new evidence was used to change Batch A. This audit found no material new evidence that would justify reopening a Batch A decision; the production raw-description gap remains a general limitation, not new evidence.

## Audit disposition

| Evidence classification | Count |
| --- | ---: |
| `SUFFICIENT_FOR_OWNER_REVIEW` | 0 |
| `PARTIAL_EVIDENCE` | 4 |
| `INSUFFICIENT_EVIDENCE` | 0 |
| `CONFLICTING_EVIDENCE` | 2 |

All six candidates are verified as unique, and all six source records are traceable. None is cleared for owner identity decisions yet: obtain the raw source descriptions first, and resolve the QA/Software Test pair jointly. The source enum remains informational; this report does not choose any value or change a production identity.

## Safety

No database connection, SQL, migration, seed, write, owner decision, mapping, merge, deletion, split, rename, reclassification, or push was performed. The Phase 5E manifests, Batch A CSV, worksheet, and owner decisions were not modified.
