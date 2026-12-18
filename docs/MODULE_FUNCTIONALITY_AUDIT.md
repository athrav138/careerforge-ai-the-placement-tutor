# Module Functionality Audit

**Date:** 2026-12-04  
**Phase:** A — route/source inventory  
**Rule:** A route or service existing in source is not sufficient evidence of a complete module.

> **Historical snapshot (2026-12-04):** The GitHub and LinkedIn rows below describe the pre-retirement application and are not current product status. See [the current integration retirement and compatibility audit](EXTERNAL_INTEGRATION_RETIREMENT.md).

| Module | Frontend/API source | Data/auth source | Current verification status |
| --- | --- | --- | --- |
| Dashboard/readiness | Present | Overview/readiness services and student profile scoping present | Prior local tests reported; no current authenticated browser verification |
| Career analysis | Present | Career analysis API and shared career/skill services present; dashboard tolerates missing optional SkillGap/CareerRecommendation schema | Local suite and production compilation pass; legacy-schema fallback tested; authenticated database flow unverified |
| Skill gap analysis | Present | Declared skills, SkillPerformance, assessment history, role requirements are composed in service | Local logic historically tested; deployed schema and page request unverified |
| Learning roadmap | Present | Roadmap service and task APIs present | Local logic historically tested; generation/persistence against current DB unverified |
| Project recommendations | Present | Ranking/refresh service and saved recommendations present | Current GET loads saved rows; refresh writes; neither was exercised in Phase A |
| Resume analyzer | Present | Upload and analysis routes use Prisma and parser libraries | Upload/parser resource limits need work; historical migration risk blocks data confidence |
| Aptitude | Present | Assessment, attempt, answer, scoring, and skill evidence routes present | Local/offline reports exist; authenticated persistence unverified |
| Mock interviews | Present | Session, answer, submit, evaluation/result routes present | Gemini scoring live behavior and authenticated lifecycle unverified |
| AI mentor | Present | Conversation/context/Gemini service present | Provider, quota, privacy, and live behavior unverified |
| GitHub evidence | Present | Token encryption and repository sync services present | OAuth/token scope, live sync, and revocation unverified |
| LinkedIn evidence | Present | Manual profile import and profile APIs present | Protected API/scraping not established; live integration unverified |
| Jobs/applications | Present | Recommendation, match, save, and application APIs present | Data sourcing, application persistence, and student isolation require flow tests |
| Profile/onboarding | Present | Profile API and identity-linked student profile present | Authenticated registration/onboarding/update path unverified |
| Placement preparation/tracking | Present | Composes readiness, analysis, roadmap, and action data; action generation tolerates failed recommendation refreshes and retains saved optional-source actions | Local suite/build/lint pass; authenticated database workflow remains unverified |
| Notifications/action center | Present | Student-scoped actions and notification APIs present | Local logic reports exist; ownership and real data flow need browser/API review |
| Portfolio | Present | Portfolio page and evidence services present | Persistence and export/user flow not verified |
| PWA | Present | Manifest, service worker, install UI, offline page present per prior audit | Native install remains unverified; prior public-route QA is historical |

## Phase B frontend evidence

Public/account landmarks and informational heading order are now covered by Playwright. Synthetic dashboard widget layout and empty states passed at eight widths. This is not authenticated integration coverage.

## Coverage conclusion

No module is classified “production complete” from the current inspection. Phase B covers public/account semantics and synthetic dashboard layout only. Phases C/D cover API/data contracts; Phase E covers auth/security; Phase F runs the full safe local suite; isolated/live behaviors remain gated by the database and deployment approval boundaries.
