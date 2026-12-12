// Phase 22D — fast PostgreSQL concurrency verification.
// Minimized delays to avoid Neon Free tier scale-to-zero.
// Usage: node tests/integration/roadmap-conc-fast.mjs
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
// Use pooled URL for better connection handling
const url = env.DATABASE_URL || env.DIRECT_URL;
if (!url) throw new Error('Missing DATABASE_URL/DIRECT_URL in .env.integration.local');

const host = new URL(url).hostname;
if (!host.includes('ep-falling-violet-axe7q5qh')) {
  throw new Error(`Refusing to run: DATABASE_URL host ${host} is not the approved test endpoint.`);
}

const prisma = new PrismaClient({ datasources: { db: { url } } });
const prisma2 = new PrismaClient({ datasources: { db: { url } } });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // ── Target verification ──────────────────────────────────────────────
  const [ledger] = await prisma.$queryRaw`SELECT count(*)::int AS c FROM public."_prisma_migrations" WHERE rolled_back_at IS NULL`;
  check('migration ledger has 32 applied', ledger.c === 32, `count=${ledger.c}`);

  // ── Fixtures ─────────────────────────────────────────────────────────
  const tag = `fast-${Date.now()}`;
  const user = await prisma.user.create({ data: { name: 'Fast Test', email: `${tag}@test.local` } });
  const profile = await prisma.studentProfile.create({ data: { userId: user.id } });
  const role = await prisma.careerRole.findFirst({ select: { id: true } });
  const roadmap = await prisma.learningRoadmap.create({
    data: { studentProfileId: profile.id, careerRoleId: role.id, title: `${tag} roadmap` },
  });

  try {
    // ── Test 1: Concurrent identical task inserts dedupe ───────────────
    const task = { title: `Dedupe probe ${tag}`, category: 'PRACTICE', skillId: null, difficulty: 'MEDIUM' };
    const roadmapId = roadmap.id;
    const [a, b] = await Promise.all([
      prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
        const existing = await tx.learningRoadmap.findUnique({
          where: { id: roadmapId },
          select: { id: true, tasks: { select: { title: true, category: true, skillId: true } } },
        });
        if (!existing) throw new Error('Roadmap not found.');
        const keys = new Set();
        for (const t of existing.tasks) {
          if (t.skillId) keys.add(`skill:${t.skillId}:${t.category}`);
          keys.add(`title:${t.title.trim().toLowerCase()}`);
        }
        const k = `title:${task.title.trim().toLowerCase()}`;
        if (keys.has(k)) return 0;
        await tx.roadmapTask.create({
          data: { roadmapId, title: task.title, category: task.category, difficulty: task.difficulty, status: 'NOT_STARTED', source: 'CAREER_GAP', priority: 'MEDIUM' },
        });
        return 1;
      }, { maxWait: 10_000, timeout: 30_000 }),
      prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
        const existing = await tx.learningRoadmap.findUnique({
          where: { id: roadmapId },
          select: { id: true, tasks: { select: { title: true, category: true, skillId: true } } },
        });
        if (!existing) throw new Error('Roadmap not found.');
        const keys = new Set();
        for (const t of existing.tasks) {
          if (t.skillId) keys.add(`skill:${t.skillId}:${t.category}`);
          keys.add(`title:${t.title.trim().toLowerCase()}`);
        }
        const k = `title:${task.title.trim().toLowerCase()}`;
        if (keys.has(k)) return 0;
        await tx.roadmapTask.create({
          data: { roadmapId, title: task.title, category: task.category, difficulty: task.difficulty, status: 'NOT_STARTED', source: 'CAREER_GAP', priority: 'MEDIUM' },
        });
        return 1;
      }, { maxWait: 10_000, timeout: 30_000 }),
    ]);
    const dupCount = await prisma.roadmapTask.count({ where: { roadmapId: roadmap.id, title: task.title } });
    check('concurrent identical inserts produce exactly one task', dupCount === 1, `added=${a}+${b}, rows=${dupCount}`);

    // ── Test 2: FOR UPDATE serializes competing writers ───────────────
    let order = '';
    const t1 = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
      order += 'A-lock ';
      await sleep(200); // Reduced from 400ms
      order += 'A-write ';
    }, { timeout: 15000 });
    await sleep(50);
    const t2 = prisma2.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
      order += 'B-lock ';
    }, { timeout: 15000 });
    await Promise.all([t1, t2]);
    check('FOR UPDATE serializes competing writers', order.trim() === 'A-lock A-write B-lock', order.trim());

    // ── Test 3: SKIP LOCKED claims partition events ───────────────────
    const eventIds = [];
    for (let i = 0; i < 3; i++) {
      const e = await prisma.roadmapSyncEvent.create({
        data: { studentProfileId: profile.id, eventType: 'ASSESSMENT_SUBMITTED', sourceEventId: `${tag}-${i}` },
      });
      eventIds.push(e.id);
    }
    const [claimA, claimB] = await Promise.all([
      prisma.$queryRaw`
        WITH due AS (
          SELECT "id" FROM "RoadmapSyncEvent"
          WHERE "status" = 'PENDING' AND "nextAttemptAt" <= now()
            AND "studentProfileId" = ${profile.id}
          ORDER BY "createdAt" ASC
          LIMIT 25
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "RoadmapSyncEvent" AS event
        SET "status" = 'PROCESSING', "attempts" = event."attempts" + 1, "claimedAt" = now(), "updatedAt" = now()
        FROM due WHERE event."id" = due."id"
        RETURNING event."id"
      `,
      prisma2.$queryRaw`
        WITH due AS (
          SELECT "id" FROM "RoadmapSyncEvent"
          WHERE "status" = 'PENDING' AND "nextAttemptAt" <= now()
            AND "studentProfileId" = ${profile.id}
          ORDER BY "createdAt" ASC
          LIMIT 25
          FOR UPDATE SKIP LOCKED
        )
        UPDATE "RoadmapSyncEvent" AS event
        SET "status" = 'PROCESSING', "attempts" = event."attempts" + 1, "claimedAt" = now(), "updatedAt" = now()
        FROM due WHERE event."id" = due."id"
        RETURNING event."id"
      `,
    ]);
    const idsA = new Set(claimA.map((e) => e.id));
    const overlap = claimB.filter((e) => idsA.has(e.id));
    const claimedAll = new Set([...claimA, ...claimB].map((e) => e.id));
    check('SKIP LOCKED claims partition events with no overlap', overlap.length === 0 && claimedAll.size === 3,
      `A=${claimA.length} B=${claimB.length} overlap=${overlap.length}`);

    // ── Test 4: Expired PROCESSING claim recovery ─────────────────────
    await prisma.roadmapSyncEvent.update({
      where: { id: eventIds[0] },
      data: { claimedAt: new Date(Date.now() - 10 * 60_000) },
    });
    const reclaim = await prisma.$queryRaw`
      WITH due AS (
        SELECT "id" FROM "RoadmapSyncEvent"
        WHERE ("status" = 'PENDING' AND "nextAttemptAt" <= now())
           OR ("status" = 'PROCESSING' AND "claimedAt" < now() - make_interval(mins => 5))
          AND "studentProfileId" = ${profile.id}
        ORDER BY "createdAt" ASC
        LIMIT 25
        FOR UPDATE SKIP LOCKED
      )
      UPDATE "RoadmapSyncEvent" AS event
      SET "status" = 'PROCESSING', "attempts" = event."attempts" + 1, "claimedAt" = now(), "updatedAt" = now()
      FROM due WHERE event."id" = due."id"
      RETURNING event."id", event."attempts"
    `;
    check('expired PROCESSING claim is reclaimed', reclaim.some((e) => e.id === eventIds[0] && e.attempts === 2));

    // ── Test 5: Transaction atomicity (evidence + outbox) ───────────────
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
      await tx.roadmapTask.create({
        data: { roadmapId: roadmap.id, title: `Atomic ${tag}`, category: 'SKILL', difficulty: 'MEDIUM', status: 'NOT_STARTED', source: 'CAREER_GAP', priority: 'LOW' },
      });
      await tx.roadmapSyncEvent.create({
        data: { studentProfileId: profile.id, eventType: 'RESUME_GAPS_UPDATED', sourceEventId: `${tag}-atomic` },
      });
    });
    const [atomicTask, atomicEvent] = await Promise.all([
      prisma.roadmapTask.count({ where: { title: `Atomic ${tag}` } }),
      prisma.roadmapSyncEvent.count({ where: { sourceEventId: `${tag}-atomic` } }),
    ]);
    check('committed tx persists both task and outbox event', atomicTask === 1 && atomicEvent === 1, `task=${atomicTask} event=${atomicEvent}`);

    // ── Test 6: Rollback removes both ─────────────────────────────────────
    let rolledBack = false;
    try {
      await prisma.$transaction(async (tx) => {
        await tx.roadmapTask.create({
          data: { roadmapId: roadmap.id, title: `Rollback ${tag}`, category: 'SKILL', difficulty: 'MEDIUM', status: 'NOT_STARTED', source: 'CAREER_GAP', priority: 'LOW' },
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
      prisma.roadmapTask.count({ where: { title: `Rollback ${tag}` } }),
      prisma.roadmapSyncEvent.count({ where: { sourceEventId: `${tag}-rollback` } }),
    ]);
    check('rolled-back tx persists neither task nor event', rbTask === 0 && rbEvent === 0, `task=${rbTask} event=${rbEvent}`);

    // ── Test 7: COMPLETED task preservation ─────────────────────────────
    const completedTask = await prisma.roadmapTask.create({
      data: { roadmapId: roadmap.id, title: `Done ${tag}`, category: 'SKILL', difficulty: 'MEDIUM', status: 'COMPLETED', completedAt: new Date(), source: 'CAREER_GAP', priority: 'LOW', verificationState: 'VERIFIED', verifiedAt: new Date() },
    });
    const rmId = roadmap.id;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${profile.id} FOR UPDATE`;
      const existing = await tx.learningRoadmap.findUnique({
        where: { id: rmId },
        select: { id: true, tasks: { select: { title: true, category: true, skillId: true } } },
      });
      if (!existing) throw new Error('Roadmap not found.');
      const keys = new Set();
      for (const t of existing.tasks) {
        if (t.skillId) keys.add(`skill:${t.skillId}:${t.category}`);
        keys.add(`title:${t.title.trim().toLowerCase()}`);
      }
      const k = `title:${`Done ${tag}`.trim().toLowerCase()}`;
      if (keys.has(k)) return; // Skip deduped
      await tx.roadmapTask.create({
        data: { roadmapId: rmId, title: `Done ${tag}`, category: 'SKILL', difficulty: 'MEDIUM', status: 'NOT_STARTED', source: 'CAREER_GAP', priority: 'MEDIUM' },
      });
    });
    const preservedCount = await prisma.roadmapTask.count({ where: { title: `Done ${tag}` } });
    check('completed/verified task not duplicated by locked writer', preservedCount === 1, `count=${preservedCount}`);

  } finally {
    await prisma.roadmapSyncEvent.deleteMany({ where: { studentProfileId: profile.id } });
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    await prisma.$disconnect();
    await prisma2.$disconnect();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error('roadmap-conc-fast failed:', error);
  process.exit(1);
});
