# Career Intelligence — Data Sources & Licenses

The current catalogue (`prisma/data/`) is **expert-curated** project data, not bulk imports of third-party datasets. All records carry `source`/`verificationStatus` provenance. External datasets (O*NET, ESCO, job postings) were **not** imported — see gaps below.

## Curated sources (`prisma/data/sources/sources.json`)

| Source | URL | License | Notes |
|---|---|---|---|
| Official Vendor Documentation | developer.mozilla.org etc. | CC-BY-SA-2.5 / vendor terms | LearningResource URLs point to official docs |
| freeCodeCamp Curriculum | freecodecamp.org/learn | BSD-3-Clause | Open curriculum |
| The Odin Project | theodinproject.com | MIT | Open-source curriculum |
| Kaggle Learn | kaggle.com/learn | Platform terms | Free micro-courses |
| fast.ai Courses | course.fast.ai | Apache-2.0 | Open course materials |
| Hugging Face Learn | huggingface.co/learn | Apache-2.0 | Open course materials |
| NPTEL Courses | nptel.ac.in | CC-BY-NC-SA | University lecture courses |
| TryHackMe Rooms | tryhackme.com | Platform terms | Hands-on security labs |
| OWASP Projects | owasp.org | CC-BY-SA / Apache-2.0 | Open security standards |
| MITRE ATT&CK | attack.mitre.org | Apache-2.0 | Open threat framework |
| Pro Git Book | git-scm.com/book | CC-BY-NC-SA-3.0 | Free book |
| LeetCode Problems | leetcode.com | Platform terms | Practice platform (link only) |
| Coursera Courses | coursera.org | Platform terms | Links only; audit options |
| Clean Code (book) | oreilly.com | Copyrighted | Reference only; not redistributed |

## Planned external sources (not yet imported)
| Source | URL | License | Status |
|---|---|---|---|
| O*NET Database | onetcenter.org/database.html | Public domain (US gov) | Pending — taxonomy reference only |
| ESCO | esco.ec.europa.eu | CC-BY-4.0 | Pending — taxonomy reference only |
| GitHub REST API | docs.github.com/en/rest | API terms | Pending — repo verification |
| Licensed job-posting datasets | — | varies | Pending — lawful sources only |

## Rules followed
- No scraping of restricted platforms (e.g., LinkedIn).
- No invented URLs: all `url` fields are well-known official destinations.
- License/attribution retained per record in `DataSource` and `LearningResource.source`.
- `verificationStatus`: VERIFIED→`VERIFIED_EXTERNAL`, CURATED→`CURATED_CONCEPT`.
