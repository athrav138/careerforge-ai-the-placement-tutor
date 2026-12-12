# Phase 19 career intelligence scoring

Career role matching and vacancy matching answer different questions. Career role recommendations compare a profile with the role catalog. Job matching compares a profile with the requirements of a stored vacancy. Neither score predicts hiring, eligibility, or employment.

## Career role score

`src/lib/career-role-matching.ts` is the shared career-role scorer. Its configurable source credits are model rules, not measured probabilities:

| Available signal | Credit |
| --- | ---: |
| Assessment | Recorded skill accuracy (0–100) |
| Completed portfolio project | 80 |
| GitHub analyzer evidence | High 80, medium 65, low 45 |
| Professional evidence record | High 80, medium 65, low 45 |
| Latest analyzed resume mention | 45 |
| LinkedIn skill mention | 45 |
| Student or portfolio declaration | 30 |
| Inferred professional signal | 25 |

Assessment accuracy takes precedence when an assessment exists for a skill. Otherwise the highest available source credit is used. Credits from duplicate sources are never added together. For a verified role requirement with a positive score threshold, skill credit is divided by that threshold and capped at 100. A verified requirement's importance weights are essential 3, important 2, optional 1; requirements without verified metadata use equal weight 1.

The evidence match score is the weighted average for role skills with at least one evidence signal. Evidence coverage is the weight of those observed skills divided by the weight of all listed role skills. A skill with no signal is reported as unknown and excluded from the score average; it is not treated as a zero assessment. No score is returned when there are no observed skills. Source names, available timestamps, and details are retained for explanation.

These credits are explicit heuristics and are not empirically calibrated. They are intended to make source quality and score changes inspectable. They should be calibrated against labeled outcomes before being presented as predictive confidence.

## Vacancy score

The vacancy scorer in `src/lib/job-matching.ts` remains separate: 60% required-skill coverage, 15% preferred-skill coverage, and 25% share of matched skills with assessment, completed-project, GitHub, or eligible professional evidence. Resume and LinkedIn mentions count as profile overlap but remain unverified. Education and experience notes are shown separately and do not alter the skill score. Vacancy records do not store per-skill proficiency thresholds, so the current matcher cannot compare a measured proficiency with a vacancy-specific required level.

## Data limits

Evidence freshness is reported where the existing source has a timestamp; the scorer does not invent an age penalty. Completed portfolio projects and analyzer-linked repository evidence are signals in saved application data, not independent audits of the work. The current Prisma schema has no per-analysis provenance columns, so the current CareerAnalysis record continues to store its existing integer score and skill arrays; no historical rows or IDs are rewritten.
