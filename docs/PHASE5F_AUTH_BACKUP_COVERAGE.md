# Phase 5F — Managed Authentication Backup Coverage

**Date:** 2026-12-11  
**Target:** Neon `frosty-star-74114153` / `br-wild-violet-axlka2p6` (`neondb`)  
**Archive:** `D:\Mega Project\careerforge-ai-backups\phase5e-20261211\neondb-full.dump`

---

## 1. Live Schema & Object Inventory (`auth`, `neon_auth`, `pgrst`)

| Schema | Live Objects in `neondb` | Live Row Counts | Included in `neondb-full.dump`? |
| --- | --- | --- | --- |
| `neon_auth` | `9` base tables (`account`, `invitation`, `jwks`, `member`, `organization`, `project_config`, `session`, `user`, `verification`) | `user: 18`, `session: 45`, `account: 18`, `verification: 1`, `jwks: 1`, `project_config: 1`, `organization: 0`, `member: 0`, `invitation: 0` | **Yes** — all `9` tables + all `9` `TABLE DATA` entries are in `neondb-full.dump` TOC. |
| `auth` | `0` tables/views/sequences; `8` functions (`init`, `jwt`, `jwt_session_init`, `organization`, `organization_id`, `session`, `uid`, `user_id`) | N/A | **Extension-owned** — `pg_depend` (`deptype = 'e'`) proves all `8` functions belong to extension `pg_session_jwt` (`0.5.0`). `neondb-full.dump` includes `EXTENSION - pg_session_jwt`. |
| `pgrst` | `0` tables; `1` function (`pre_config()`) | N/A | **Yes** — schema `pgrst` and function `pre_config()` are in `neondb-full.dump` TOC. |

---

## 2. What Can vs. Cannot Be Restored via PostgreSQL `pg_dump` / `pg_restore`

1. **Recoverable via PostgreSQL (`neondb-full.dump` + `globals-roles.sql`):**
   - All `public` application tables (`53` tables, including `User.neonAuthUserId` links) and all `9` `neon_auth` tables and rows (`user`, `account`, `session`, `jwks`, `verification`, `project_config`).
   - Role definitions, `statement_timeout` / `search_path` settings, and `GRANT` memberships in `globals-roles.sql`.
2. **Excluded / Platform-Managed Limitations:**
   - **`pg_session_jwt` extension binary:** `pg_restore` executes `CREATE EXTENSION pg_session_jwt`, which recreates `auth.*` functions **only if** the target PostgreSQL 18 server has Neon's `pg_session_jwt` extension installed. On stock local PostgreSQL 18 without `pg_session_jwt`, `CREATE EXTENSION pg_session_jwt` will fail unless skipped or installed.
   - **Neon Managed Auth control plane:** The hosted Better Auth service (`NEON_AUTH_BASE_URL`), cookie signing/JWKS rotation lifecycle, and Neon Console project-level auth configuration are **external to PostgreSQL** and require Neon-specific recovery/re-provisioning if the Neon project itself is lost.
   - **`--no-role-passwords`:** Role password hashes for `neondb_owner`, `authenticator`, and `neon_auth` are omitted from `globals-roles.sql`, and `cloud_admin` / `neon_service` / `neon_superuser` are Neon-managed roles that cannot be recreated by `neondb_owner` during a standard restore.
