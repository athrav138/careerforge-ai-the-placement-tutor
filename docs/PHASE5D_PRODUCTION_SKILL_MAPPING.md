# Phase 5D production skill mapping

The read-only inspection found **222 production skills** and **496 repository canonical skills**. Matching used normalized names, category, canonical key, and declared aliases; fuzzy similarity alone was not promoted to a mapping. Full records, relationship counts, and candidate evidence are in [`phase5d-skills.json`](../prisma/data/reconciliation/phase5d-skills.json).

| Classification | Count |
| --- | ---: |
| Exact name and category match | 177 |
| Exact name, category review required | 29 |
| Possible alias/key match | 1 |
| Ambiguous | 0 |
| Production-only / no documented candidate | 15 |

The repository catalog has 290 canonical skills with no production candidate; they remain repository-only and are not grounds to create production rows.

The 15 unmatched production labels include apparent misspellings or compound entries (`python data anlaysis dsa oop`, `data anlaysis`, `sckit learn`), abbreviations/variants (`dsa`, `oops`, `ml basics`), broad terms (`cloud`, `apis`, `networking`, `security`), tools (`seaborn`), unrelated entries (`vibe coding`, `arithmetic`, `reasoning`), and `fdsfds`. These are listed as observed values, not silently corrected. Category differences remain review items even where names match.

Each production ID and each row’s usage counts are preserved. **No skill was renamed, merged, deleted, or assigned a canonical key in production.** Owner review is required before any alias, category, typo correction, or production-only decision is applied.
