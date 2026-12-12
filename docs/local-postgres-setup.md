# Local PostgreSQL Setup for Integration Testing

## Purpose

The roadmap reliability features (row locking, outbox processing, concurrent writers) require database-backed integration testing to verify correct behavior under real PostgreSQL transactions. Neon Free tier's scale-to-zero behavior prevents reliable long-running concurrency tests.

## Requirements

- PostgreSQL 14+ (matches Neon's current version)
- Local database instance or Docker container
- Prisma migrations applied to the local database

## Quick Setup with Docker

```bash
# Start PostgreSQL
docker run --name careerforge-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=careerforge_test \
  -p 5432:5432 \
  -d postgres:16-alpine

# Apply migrations
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/careerforge_test" \
npx prisma migrate deploy

# Run integration tests
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/careerforge_test" \
node tests/integration/roadmap-reliability.mjs
```

## Without Docker

Install PostgreSQL locally and create a database:

```bash
createdb careerforge_test
DATABASE_URL="postgresql://$(whoami)@localhost:5432/careerforge_test" \
npx prisma migrate deploy
```

## Test Script

The integration test at `tests/integration/roadmap-reliability.mjs` verifies:
- Concurrent roadmap generation/refresh with row locking
- Duplicate task prevention
- Outbox event claiming with `FOR UPDATE SKIP LOCKED`
- Expired claim recovery
- Transactional atomicity (evidence + outbox event)
- Task state preservation (COMPLETED/VERIFIED)

## Current Status

Local PostgreSQL is not set up in this environment. The integration test script exists and is designed to run against any PostgreSQL instance, but requires:
1. A running PostgreSQL server
2. A database with migrations applied
3. DATABASE_URL pointing to the local instance

Until local PostgreSQL is available, database-backed concurrency verification remains a deployment gate.
