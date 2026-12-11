# Phase 5D project recommendation preservation

**Status: row-level preservation verified; no writes performed.**

The guarded read-only inspection found **25** `ProjectRecommendation` rows: **23 `RECOMMENDED` and 2 `COMPLETED`**. All referenced projects and student profiles exist. Each recommendation ID, project ID, status, and lifecycle timestamp is present in [`phase5d-project-recommendations.json`](../prisma/data/reconciliation/phase5d-project-recommendations.json). Student profile IDs were SHA-256 pseudonymized in memory; the raw IDs and all recommendation/project content are omitted.

Every row records `preserveOriginalProjectReference: true` and `preserveStatusAndProgress: true`. The two completed recommendation IDs are listed in the manifest. The manifest records only whether the proposed project mapping is supported; it does not rewrite the original project reference.

**Preservation rule:** any future import/reconciliation must retain recommendation IDs, original project references, status, and lifecycle timestamps unless a separately reviewed migration explicitly defines safe behavior. Do not remap a recommendation based only on a probable project match. No recommendation or profile data was changed.
