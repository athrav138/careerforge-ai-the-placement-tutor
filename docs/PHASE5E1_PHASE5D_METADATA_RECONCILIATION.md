# Phase 5E.1 Phase 5D metadata reconciliation

## PostgreSQL version

The Phase 5D inspection script selected `version() AS postgres_version` and required its major version to equal 18. It saved the identity in `rows.identity`, then replaced the entire `rows` object with the catalog result bundle without copying `identity`. Manifest generation later read `rows.identity?.postgres_version`, so the JSON field became `null`. This is a local serialization defect; it does not indicate that the database version query failed.

The Phase 5B sanitized result file records `PostgreSQL 18.7` for the same endpoint/database identity. The Phase 5D integrity report’s “PostgreSQL 18” is consistent with the major-version guard and Phase 5B’s captured version. The exact Phase 5D minor version is **not present in the Phase 5D JSON**, and this addendum does not rewrite it. Phase 5B’s `18.7` is only the precise version captured by that earlier run.

## Validation counts

The discrepancy describes three records/scopes, not a single validator whose count changed transparently:

| Reported count | Source and evidence | Interpretation |
| ---: | --- | --- |
| 22 | Phase 5D integrity report prose; original assertion list and machine output were not preserved | Historical reported pass. Exact names and per-check results cannot be reconstructed. |
| 31 | Current untracked `validate-phase5d-manifests.mjs` prints a hard-coded `checks: 31`; the script has 31 static assertion call sites, plus looped checksum validations | Later/current Phase 5D validator result. The displayed number is not a dynamic count of all runtime comparisons. It cannot be run unchanged now because it insists on exactly six JSON files in a directory that also contains Phase 5E/5E.1 artifacts. |
| 66 | Phase 5E validator increments its counter for each executed assertion, including repeated loop checks | Separate Phase 5E validation scope, not a revision of the original 22. |

The Phase 5D validator and Phase 5E scripts were untracked in the inspected workspace; no committed source revision or original execution transcript identifies which original 22 checks were used. There is no evidence that specific checks were removed, split, or renamed. The current 31 value should be understood as a static/hard-coded summary; 66 is the dynamic Phase 5E count. Phase 5E.1 validation independently checks the current inputs and checksum evidence.

Structured details are in [`phase5e1-validation-history.json`](../prisma/data/reconciliation/phase5e1-validation-history.json). No historical Phase 5D artifact was edited.
