# Phase 5G — Local PostgreSQL Environment Validation

**Date:** 2026-12-11  
**Result:** **BLOCKED** — `postgresql-x64-18` is running on `127.0.0.1:5432`, but no authorized credentials exist in any approved local source; existing local databases/owners cannot be enumerated or proven disposable without bypassing authentication.

---

## 1. Local PostgreSQL Installation & Service Status

| Check | Observed Value |
| --- | --- |
| **Service Name & State** | `postgresql-x64-18` (`State: Running`, `StartMode: Auto`) |
| **Service Executable** | `"C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" runservice -N "postgresql-x64-18" -D "C:\Program Files\PostgreSQL\18\data" -w` |
| **Listening Socket** | `0.0.0.0:5432` and `[::]:5432` (PID `6776`) |
| **Client Binaries** | `pg_dump (PostgreSQL) 18.6`, `pg_restore (PostgreSQL) 18.6`, `psql.exe`, `pg_dumpall.exe` under `C:\Program Files\PostgreSQL\18\bin\` |
| **Other Local Install Dirs** | `C:\Program Files\PostgreSQL\15` (directory present; no running PostgreSQL 15 service) |
| **Docker** | Not installed (`Get-Command docker` failed) |
| **Available Disk Space** | `C:\`: `46.84 GiB` free; `D:\`: `215.30 GiB` free |

---

## 2. Authentication Configuration & Approved Credential Sources

- **`C:\Program Files\PostgreSQL\18\data\pg_hba.conf` (read-only inspection):**
  - `local   all             all                                     scram-sha-256`
  - `host    all             all             127.0.0.1/32            scram-sha-256`
  - `host    all             all             ::1/128                 scram-sha-256`
  - `local   replication     all                                     scram-sha-256`
  - `host    replication     all             127.0.0.1/32            scram-sha-256`
  - `host    replication     all             ::1/128                 scram-sha-256`
- **Approved credential sources checked (no secrets exposed):**
  - `%APPDATA%\postgresql\pgpass.conf`: **Absent** (`False`).
  - `PG*` environment variables (`PGPASSWORD`, `PGUSER`, `PGHOST`, etc.): **None set**.
  - `.env`: Targets Neon production (`ep-fancy-bread-axzex13s.c-4.us-east-2.aws.neon.tech`), not local `127.0.0.1:5432`.
  - `.env.integration.local`: Targets Neon branch `ep-plain-poetry-b4cy32gr.c-6.us-east-2.aws.neon.tech`, not local `127.0.0.1:5432`.
  - Non-interactive probe: `psql.exe -h 127.0.0.1 -p 5432 -U postgres -w -l` → **Exit code `1`**: `psql: error: connection to server at "127.0.0.1", port 5432 failed: fe_sendauth: no password supplied`.

---

## 3. Target Safety Conclusion

- Per Phase 5G rules, passwords were not reset, `pg_hba.conf` was not modified, Docker was not installed, and no Neon branch or temporary database was created.
- Because `127.0.0.1:5432` enforces `scram-sha-256` with no available authorized credentials, existing local databases, roles, and data ownership on `postgresql-x64-18` could not be inspected. Therefore, **no safe, isolated, credentialed local PostgreSQL 18 restore target is available**.
