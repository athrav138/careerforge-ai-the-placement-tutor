// Phase 22E.1 — GitHub Reconciliation & Sync Worker HTTP Integration Verification
// Usage: DATABASE_URL="postgresql://postgres:...@localhost:5432/careerforge_phase22e_test" node tests/integration/phase22e1-reconciliation-worker.mjs
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) throw new Error('DATABASE_URL is required.');

const parsed = new URL(rawUrl);
const allowedHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
if (!allowedHosts.has(parsed.hostname) || parsed.hostname.includes('neon.tech')) {
  throw new Error(`Refusing to run against non-local host "${parsed.hostname}".`);
}
const dbName = parsed.pathname.replace(/^\//, '');
if (dbName !== 'careerforge_phase22e_test') {
  throw new Error(`Refusing to run against database "${dbName}".`);
}

const BASE_URL = process.env.WORKER_BASE_URL || 'http://localhost:3105';
const SECRET = process.env.ROADMAP_SYNC_WORKER_SECRET || 'phase22e1-local-test-secret';
const prisma = new PrismaClient({ datasources: { db: { url: rawUrl } } });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function callWorker(headers, body) {
  const res = await fetch(`${BASE_URL}/api/roadmap/sync-worker`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function main() {
  const createdUsers = [];
  const createdProfiles = [];
  const createdConnections = [];

  try {
    // 1. Auth checks
    const noAuth = await callWorker({}, {});
    check('Auth: missing Authorization header -> 401', noAuth.status === 401, `status=${noAuth.status}`);

    const badBearer = await callWorker({ Authorization: 'Bearer wrong-secret' }, {});
    check('Auth: invalid bearer token -> 401', badBearer.status === 401, `status=${badBearer.status}`);

    const malformed = await callWorker({ Authorization: 'Basic abc123' }, {});
    check('Auth: malformed Authorization header -> 401', malformed.status === 401, `status=${malformed.status}`);

    const validAuth = await callWorker({ Authorization: `Bearer ${SECRET}` }, { reconcile: false, limit: 5 });
    check('Auth: valid bearer token -> 200', validAuth.status === 200, `status=${validAuth.status}`);

    // 2. Request validation (bounds, invalid numeric values, modes)
    const boundsRes = await callWorker(
      { Authorization: `Bearer ${SECRET}` },
      { reconcile: false, limit: 999, reconcileMode: 'invalid', reconcileStaleWindowHours: 24 }
    );
    check('Validation: out-of-bounds limit & invalid mode handled safely -> 200', boundsRes.status === 200);

    // 3. Seed synthetic GitHubConnection + GitHubSkillEvidence for reconciliation
    const tag = randomUUID().slice(0, 8);
    const user = await prisma.user.create({
      data: { name: `P22E1 ${tag}`, email: `p22e1-${tag}@test.local` },
    });
    createdUsers.push(user.id);

    const profile = await prisma.studentProfile.create({
      data: { userId: user.id },
    });
    createdProfiles.push(profile.id);

    const conn = await prisma.gitHubConnection.create({
      data: {
        studentProfileId: profile.id,
        username: `p22e1-${tag}`,
        accessToken: 'synthetic-token-not-used',
        isActive: true,
        lastSyncedAt: new Date(),
      },
    });
    createdConnections.push(conn.id);

    await prisma.gitHubSkillEvidence.create({
      data: {
        connection: { connect: { id: conn.id } },
        skill: {
          connectOrCreate: {
            where: { name: 'TypeScript' },
            create: { name: 'TypeScript', category: 'LANGUAGE' },
          },
        },
        evidenceCount: 3,
        confidence: 'HIGH',
        lastAnalyzedAt: new Date(),
      },
    });

    // 4. Trigger reconciliation + drain via worker HTTP endpoint
    const rec1 = await callWorker(
      { Authorization: `Bearer ${SECRET}` },
      { reconcile: true, reconcileMode: 'recent', reconcileLimit: 50, limit: 25 }
    );
    check(
      'Worker reconciliation discovers & enqueues eligible GitHub evidence',
      rec1.status === 200 && rec1.json?.reconciliation?.missingEventsEnqueued >= 1,
      `enqueued=${rec1.json?.reconciliation?.missingEventsEnqueued}, scanned=${rec1.json?.reconciliation?.profilesScanned}`
    );

    // 5. Idempotency: repeated reconciliation should not enqueue duplicate events
    const rec2 = await callWorker(
      { Authorization: `Bearer ${SECRET}` },
      { reconcile: true, reconcileMode: 'recent', reconcileLimit: 50, limit: 25 }
    );
    const eventsAfter = await prisma.roadmapSyncEvent.findMany({
      where: { studentProfileId: profile.id, eventType: 'GITHUB_EVIDENCE_SYNCED' },
    });
    check(
      'Repeated reconciliation is idempotent (0 new events)',
      rec2.status === 200 && rec2.json?.reconciliation?.missingEventsEnqueued === 0 && eventsAfter.length === 1,
      `enqueued=${rec2.json?.reconciliation?.missingEventsEnqueued}, totalEvents=${eventsAfter.length}`
    );

    // 6. Concurrent worker calls do not create duplicate events
    const [c1, c2, c3] = await Promise.all([
      callWorker({ Authorization: `Bearer ${SECRET}` }, { reconcile: true, reconcileMode: 'all', limit: 25 }),
      callWorker({ Authorization: `Bearer ${SECRET}` }, { reconcile: true, reconcileMode: 'all', limit: 25 }),
      callWorker({ Authorization: `Bearer ${SECRET}` }, { reconcile: true, reconcileMode: 'all', limit: 25 }),
    ]);
    const eventsConcurrent = await prisma.roadmapSyncEvent.count({
      where: { studentProfileId: profile.id, eventType: 'GITHUB_EVIDENCE_SYNCED' },
    });
    check(
      'Concurrent worker reconciliation creates no duplicate events',
      c1.status === 200 && c2.status === 200 && c3.status === 200 && eventsConcurrent === 1,
      `totalEvents=${eventsConcurrent}`
    );

    const passed = results.filter((r) => r.ok).length;
    console.log(`\nSUMMARY: ${passed}/${results.length} checks passed.`);
    if (passed !== results.length) process.exitCode = 1;
  } finally {
    for (const pid of createdProfiles) {
      await prisma.roadmapSyncEvent.deleteMany({ where: { studentProfileId: pid } }).catch(() => {});
    }
    for (const cid of createdConnections) {
      await prisma.gitHubSkillEvidence.deleteMany({ where: { connectionId: cid } }).catch(() => {});
      await prisma.gitHubConnection.deleteMany({ where: { id: cid } }).catch(() => {});
    }
    for (const pid of createdProfiles) {
      await prisma.studentProfile.deleteMany({ where: { id: pid } }).catch(() => {});
    }
    for (const uid of createdUsers) {
      await prisma.user.deleteMany({ where: { id: uid } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
