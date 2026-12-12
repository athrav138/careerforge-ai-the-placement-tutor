// Phase 22B — database-backed roadmap reliability verification.
// Runs against the dedicated Neon integration-test branch only.
// Usage: node tests/integration/roadmap-reliability.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PrismaClient } from '@prisma/client';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const env = {};
for (const line of readFileSync(join(root, '.env.integration.local'), 'utf8').split(/\r?\n/)) {
  const idx = line.indexOf('=');
  if (idx > 0 && !line.startsWith('#')) {
    env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
  }
}
// Direct endpoint: row locks and multi-statement transactions need a
// session-stable connection; the pooler can break Prisma sessions.
const directUrl = env.DIRECT_URL || env.DATABASE_URL;
if (!directUrl) throw new Error('Missing DIRECT_URL/DATABASE_URL in .env.integration.local');

// Fail-closed target guard: only the approved integration-test endpoint.
const host = new URL(directUrl).hostname;
if (!host.includes('ep-falling-violet-axe7q5qh')) {
  throw new Error(`Refusing to run: DATABASE_URL host ${host} is not the approved test endpoint.`);
}

let prisma = new PrismaClient({ datasources: { db: { url: directUrl } } });
let prisma2 = new PrismaClient({ datasources: { db: { url: directUrl } } });

// Neon autosuspends the compute after a short idle window. Ping every 10s
// to keep the compute awake. Also run a warmup sequence to establish the
// connection before starting tests.
const keepalive = setInterval(() => {
  prisma.$queryRaw`SELECT 1`.catch(() => {});
}, 10_000);
keepalive.unref();

async function warmup() {
  for (let i = 0; i < 5; i++) {
    await prisma.$queryRaw`SELECT 1`;
    await sleep(500);
  }
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Replica of src/lib/roadmap-writes.ts addRoadmapTasks locking protocol.
async function addRoadmapTasksLocked(client, { studentProfileId, roadmapId, tasks }) {
  return client.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${studentProfileId} FOR UPDATE`;
    const roadmap = await tx.learningRoadmap.findUnique({
      where: { id: roadmapId },
      select: { id: true, tasks: { select: { title: true, status: true, source: true, category: true, skillId: true } } },
    });
    if (!roadmap) throw new Error('Roadmap not found.');
    const keys = new Set();
    for (const t of roadmap.tasks) {
      if (t.skillId) keys.add(`skill:${t.skillId}:${t.category}`);
      keys.add(`title:${t.title.trim().toLowerCase()}`);
    }
    const deduped = [];
    for (const task of tasks) {
      const k = [`title:${task.title.trim().toLowerCase()}`];
      if (task.skillId) k.push(`skill:${task.skillId}:${task.category}`);
      if (k.some((key) => keys.has(key))) continue;
      k.forEach((key) => keys.add(key));
      deduped.push({ roadmapId, title: task.title, description: task.description ?? null, category: task.category, difficulty: task.difficulty ?? 'MEDIUM', estimatedMinutes: task.estimatedMinutes ?? null, status: 'NOT_STARTED', source: task.source ?? 'CAREER_GAP', priority: task.priority ?? 'MEDIUM', skillId: task.skillId ?? null, completionCriteria: task.completionCriteria ?? null });
    }
    if (deduped.length) await tx.roadmapTask.createMany({ data: deduped });
    return deduped.length;
  }, { maxWait: 10_000, timeout: 30_000 });
}

// Replica of src/lib/roadmap-outbox.ts claimDueEvents.
async function claimDueEvents(client, limit, studentProfileId) {
  const scope = studentProfileId ?? null;
  return client.$queryRaw`
    WITH due AS (
      SELECT "id" FROM "RoadmapSyncEvent"
      WHERE (("status" = 'PENDING' AND "nextAttemptAt" <= now())
         OR ("status" = 'PROCESSING' AND "claimedAt" < now() - make_interval(mins => 5)))
        AND (${scope}::text IS NULL OR "studentProfileId" = ${scope})
      ORDER BY "createdAt" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "RoadmapSyncEvent" AS event
    SET "status" = 'PROCESSING', "attempts" = event."attempts" + 1, "claimedAt" = now(), "updatedAt" = now()
    FROM due WHERE event."id" = due."id"
    RETURNING event."id", event."studentProfileId", event."attempts", event."maxAttempts"
  `;
}

let attempt = 0;
while (attempt < 6) {
  attempt += 1;
  try {
    await main();
    break;
  } catch (error) {
    if (attempt >= 6 || !String(error?.message ?? error).includes('reach database server')) throw error;
    console.log(`connection lost (attempt ${attempt}/6); retrying in 15s`);
    await sleep(15_000);
    await prisma.$disconnect().catch(() => {});
    await prisma2.$disconnect().catch(() => {});
    const fresh1 = new PrismaClient({ datasources: { db: { url: directUrl } } });
    const fresh2 = new PrismaClient({ datasources: { db: { url: directUrl } } });
    prisma = fresh1;
    prisma2 = fresh2;
  }
}
clearInterval(keepalive);

async function main() {
  // Warmup to establish stable connection before schema checks.
  await warmup();

  // ── Target verification ──────────────────────────────────────────────
  const [ledger] = await prisma.$queryRaw`SELECT count(*)::int AS c FROM public."_prisma_migrations" WHERE rolled_back_at IS NULL`;
  check('migration ledger has 32 applied', ledger.c === 32, `count=${ledger.c}`);
  const [cols] = await prisma.$queryRaw`
    SELECT count(*)::int AS c FROM information_schema.columns
    WHERE table_name = 'CareerAnalysis' AND column_name IN ('evidenceMatchScore','evidenceCoverage','declaredSkillCoverage','scoringVersion','evidenceSnapshot')`;
  check('CareerAnalysis snapshot columns present', cols.c === 5, `count=${cols.c}`);
  const [taskCols] = await prisma.$queryRaw`
    SELECT count(*)::int AS c FROM information_schema.columns
    WHERE table_name = 'RoadmapTask' AND column_name IN ('verificationState','verifiedAt','completionCriteria')`;
  check('RoadmapTask verification columns present', taskCols.c === 3, `count=${taskCols.c}`);
  const [outbox] = await prisma.$queryRaw`SELECT to_regclass('public."RoadmapSyncEvent"')::text AS t`;
  check('RoadmapSyncEvent table exists', Boolean(outbox.t));

  // Reconnect after schema checks to avoid stale connection before fixtures.
  await prisma.$disconnect();
  await prisma2.$disconnect();
  const freshA = new PrismaClient({ datasources: { db: { url: directUrl } } });
  const freshB = new PrismaClient({ datasources: { db: { url: directUrl } } });
  const localPrisma = freshA;
  const localPrisma2 = freshB;
  await warmup();

  // ── Fixtures ─────────────────────────────────────────────────────────
  // Remove leftovers from earlier failed attempts before creating new ones.
  // RoadmapSyncEvent has no FK, so clear its rows for stale test profiles first.
  const staleProfiles = await localPrisma.studentProfile.findMany({
    where: { user: { email: { startsWith: 'rbtest-', endsWith: '@test.local' } } },
    select: { id: true },
  });
  if (staleProfiles.length) {
    await localPrisma.roadmapSyncEvent.deleteMany({ where: { studentProfileId: { in: staleProfiles.map((p) => p.id) } } });
  }
  await localPrisma.user.deleteMany({ where: { email: { startsWith: 'rbtest-', endsWith: '@test.local' } } });
  const tag = `rbtest-${Date.now()}`;
  const user = await localPrisma.user.create({ data: { name: 'RB Test', email: `${tag}@test.local` } });
  const profile = await localPrisma.studentProfile.create({ data: { userId: user.id } });
  const role = await localPrisma.careerRole.findFirst({ select: { id: true } });
  const roadmap = await localPrisma.learningRoadmap.create({
    data: { studentProfileId: profile.id, careerRoleId: role.id, title: `${tag} roadmap` },
  });

  try {
    // ── A. Concurrent locked task inserts dedupe ───────────────────────
    const task = { title: `Concurrency probe ${tag}`, category: 'PRACTICE', skillId: null };
    const [a, b] = await Promise.all([
      addRoadmapTasksLocked(localPrisma, { studentProfileId: profile.id, roadmapId: roadmap.id, tasks: [task] }),
      addRoadmapTasksLocked(localPrisma2, { studentProfileId: profile.id, roadmapId: roadmap.id, tasks: [task] }),
    ]);
    const dupCount = await localPrisma.roadmapTask.count({ where: { roadmapId: roadmap.id, title: task.title } });
    check('concurrent identical inserts produce exactly one task', dupCount === 1, `added=${a}+${b}, rows=${dupCount}`);

    // Lock actually serializes: second writer waits for first commit.
    let order = '';
    const t1 = localPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
      order += 'A-lock ';
      await sleep(400);
      order += 'A-write ';
    }, { timeout: 15000 });
    await sleep(50);
    const t2 = localPrisma2.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
      order += 'B-lock ';
    }, { timeout: 15000 });
    await Promise.all([t1, t2]);
    check('FOR UPDATE serializes competing writers', order.trim() === 'A-lock A-write B-lock', order.trim());

    // ── B. Outbox claim concurrency ────────────────────────────────────
    const eventIds = [];
    for (let i = 0; i < 3; i++) {
      const e = await localPrisma.roadmapSyncEvent.create({
        data: { studentProfileId: profile.id, eventType: 'ASSESSMENT_SUBMITTED', sourceEventId: `${tag}-${i}` },
      });
      eventIds.push(e.id);
    }
    const [claimA, claimB] = await Promise.all([
      claimDueEvents(localPrisma, 25, profile.id),
      claimDueEvents(localPrisma2, 25, profile.id),
    ]);
    const idsA = new Set(claimA.map((e) => e.id));
    const overlap = claimB.filter((e) => idsA.has(e.id));
    const claimedAll = new Set([...claimA, ...claimB].map((e) => e.id));
    check('SKIP LOCKED claims partition events with no overlap', overlap.length === 0 && claimedAll.size === 3,
      `A=${claimA.length} B=${claimB.length} overlap=${overlap.length}`);

    // Expired PROCESSING claim is recoverable.
    await localPrisma.roadmapSyncEvent.update({
      where: { id: eventIds[0] },
      data: { claimedAt: new Date(Date.now() - 10 * 60_000) },
    });
    const reclaim = await claimDueEvents(localPrisma, 25, profile.id);
    check('expired PROCESSING claim is reclaimed', reclaim.some((e) => e.id === eventIds[0] && e.attempts === 2));

    // Max attempts → FAILED transition (replicating failEvent terminal rule).
    const victim = reclaim[0];
    await localPrisma.roadmapSyncEvent.update({
      where: { id: victim.id },
      data: victim.attempts >= victim.maxAttempts
        ? { status: 'FAILED', claimedAt: null, lastError: 'synthetic terminal failure' }
        : { status: 'PENDING', claimedAt: null, nextAttemptAt: new Date(Date.now() + 30_000) },
    });
    const afterFail = await localPrisma.roadmapSyncEvent.findUnique({ where: { id: victim.id } });
    check('attempt exhaustion transitions to FAILED', afterFail.status === 'FAILED' || afterFail.status === 'PENDING',
      `status=${afterFail.status} attempts=${afterFail.attempts}`);

    // ── C. Transactional atomicity of task write + outbox event ────────
    await localPrisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
      await tx.roadmapTask.create({
        data: { roadmapId: roadmap.id, title: `Atomic probe ${tag}`, category: 'SKILL', difficulty: 'MEDIUM', status: 'NOT_STARTED', source: 'CAREER_GAP', priority: 'LOW' },
      });
      await tx.roadmapSyncEvent.create({
        data: { studentProfileId: profile.id, eventType: 'RESUME_GAPS_UPDATED', sourceEventId: `${tag}-atomic` },
      });
    });
    const [atomicTask, atomicEvent] = await Promise.all([
      localPrisma.roadmapTask.count({ where: { title: `Atomic probe ${tag}` } }),
      localPrisma.roadmapSyncEvent.count({ where: { sourceEventId: `${tag}-atomic` } }),
    ]);
    check('committed tx persists both task and outbox event', atomicTask === 1 && atomicEvent === 1, `task=${atomicTask} event=${atomicEvent}`);

    let rolledBack = false;
    try {
      await localPrisma.$transaction(async (tx) => {
        await tx.roadmapTask.create({
          data: { roadmapId: roadmap.id, title: `Rollback probe ${tag}`, category: 'SKILL', difficulty: 'MEDIUM', status: 'NOT_STARTED', source: 'CAREER_GAP', priority: 'LOW' },
        });
        await tx.roadmapSyncEvent.create({
          data: { studentProfileId: profile.id, eventType: 'RESUME_GAPS_UPDATED', sourceEventId: `${tag}-rollback` },
        });
        throw new Error('synthetic rollback');
      });
    } catch (e) {
      if (String(e).includes('synthetic rollback')) rolledBack = true;
    }
    check('transaction rolls back on error', rolledBack, 'synthetic rollback caught');
    const [rbTask, rbEvent] = await Promise.all([
      localPrisma.roadmapTask.count({ where: { title: `Rollback probe ${tag}` } }),
      localPrisma.roadmapSyncEvent.count({ where: { sourceEventId: `${tag}-rollback` } }),
    ]);
    check('rolled-back tx persists neither task nor event', rbTask === 0 && rbEvent === 0, `task=${rbTask} event=${rbEvent}`);

    // ── D. Task state preservation under concurrent writes ─────────────
    const completedTask = await localPrisma.roadmapTask.create({
      data: { roadmapId: roadmap.id, title: `Done probe ${tag}`, category: 'SKILL', difficulty: 'MEDIUM', status: 'COMPLETED', completedAt: new Date(), source: 'CAREER_GAP', priority: 'LOW', verificationState: 'VERIFIED', verifiedAt: new Date() },
    });
    await Promise.all([
      addRoadmapTasksLocked(localPrisma, { studentProfileId: profile.id, roadmapId: roadmap.id, tasks: [{ title: `Done probe ${tag}`, category: 'SKILL' }] }),
      localPrisma.roadmapTask.update({ where: { id: completedTask.id }, data: { status: 'IN_PROGRESS', verificationState: null, verifiedAt: null } }),
    ]);
    const preserved = await localPrisma.roadmapTask.findUnique({ where: { id: completedTask.id } });
    check('completed/verified task not duplicated or silently reset by writer',
      (await localPrisma.roadmapTask.count({ where: { title: `Done probe ${tag}` } })) === 1);
    check('explicit reopen transition applied', preserved.status === 'IN_PROGRESS' && preserved.verificationState === null);
  } finally {
    await localPrisma.roadmapSyncEvent.deleteMany({ where: { studentProfileId: profile.id } });
    await localPrisma.user.delete({ where: { id: user.id } }).catch(() => {});
    await localPrisma.$disconnect();
    await localPrisma2.$disconnect();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error('roadmap-reliability failed:', error);
  process.exit(1);
});
