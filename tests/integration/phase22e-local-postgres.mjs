// Phase 22E — Local PostgreSQL Concurrency, Outbox, and Stress Verification
// Usage: DATABASE_URL="postgresql://postgres:...@localhost:5432/careerforge_phase22e_test" node tests/integration/phase22e-local-postgres.mjs
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) {
  throw new Error('DATABASE_URL environment variable is required.');
}

const parsed = new URL(rawUrl);
const allowedHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
if (!allowedHosts.has(parsed.hostname)) {
  throw new Error(`Refusing to run: host "${parsed.hostname}" is not local.`);
}
if (parsed.hostname.includes('neon.tech')) {
  throw new Error('Refusing to run: Neon hostnames are forbidden.');
}
const dbName = parsed.pathname.replace(/^\//, '');
if (dbName !== 'careerforge_phase22e_test') {
  throw new Error(`Refusing to run: database "${dbName}" must be "careerforge_phase22e_test".`);
}

console.log(`Target: postgresql://${parsed.hostname}:${parsed.port || '5432'}/${dbName}`);

const createClient = () => new PrismaClient({ datasources: { db: { url: rawUrl } } });
const pool = Array.from({ length: 6 }, () => createClient());
const prisma = pool[0];

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function createTestFixture(suffix, roleId) {
  const tag = `p22e-${suffix}-${randomUUID().slice(0, 8)}`;
  const user = await prisma.user.create({
    data: { name: `Phase22E ${suffix}`, email: `${tag}@test.local` },
  });
  const profile = await prisma.studentProfile.create({
    data: { userId: user.id },
  });
  const roadmap = await prisma.learningRoadmap.create({
    data: {
      studentProfile: { connect: { id: profile.id } },
      careerRole: { connect: { id: roleId } },
      title: `Phase22E Roadmap ${suffix}`,
    },
  });
  return { userId: user.id, studentId: profile.id, roadmapId: roadmap.id };
}

async function cleanupFixture({ userId, studentId, roadmapId }) {
  await prisma.roadmapSyncEvent.deleteMany({ where: { studentProfileId: studentId } });
  await prisma.roadmapTask.deleteMany({ where: { roadmapId } });
  await prisma.learningRoadmap.deleteMany({ where: { id: roadmapId } });
  await prisma.careerAnalysis.deleteMany({ where: { studentProfileId: studentId } });
  await prisma.studentProfile.deleteMany({ where: { id: studentId } });
  await prisma.user.deleteMany({ where: { id: userId } });
}

async function main() {
  const fixtures = [];
  let createdRoleId = null;

  try {
    // 1. Verify migration ledger & required tables
    const [ledger] = await prisma.$queryRaw`
      SELECT count(*)::int AS c FROM public."_prisma_migrations" WHERE rolled_back_at IS NULL AND finished_at IS NOT NULL
    `;
    check('migration ledger has 32 applied', ledger.c === 32, `count=${ledger.c}`);

    let role = await prisma.careerRole.findFirst({ select: { id: true } });
    if (!role) {
      role = await prisma.careerRole.create({
        data: {
          title: 'Phase22E Test Role',
          domain: 'Software Engineering',
          description: 'Synthetic test role',
        },
        select: { id: true },
      });
      createdRoleId = role.id;
    }

    // 2. SELECT ... FOR UPDATE serialization + Concurrent roadmap generation & task deduplication
    const fxLock = await createTestFixture('lock', role.id);
    fixtures.push(fxLock);

    const eventsOrder = [];
    await Promise.all([
      pool[0].$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "StudentProfile" WHERE id = ${fxLock.studentId} FOR UPDATE`;
        eventsOrder.push('w1-acquired');
        await sleep(120);
        await tx.roadmapTask.create({
          data: {
            roadmapId: fxLock.roadmapId,
            title: 'Build REST API',
            description: 'Core backend skill',
            category: 'PROJECT', difficulty: 'MEDIUM',
            priority: 'HIGH',
            status: 'PENDING',
            source: 'GAP',
          },
        });
        eventsOrder.push('w1-committed');
      }),
      (async () => {
        await sleep(25);
        await pool[1].$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "StudentProfile" WHERE id = ${fxLock.studentId} FOR UPDATE`;
          eventsOrder.push('w2-acquired');
          const existing = await tx.roadmapTask.findMany({
            where: { roadmapId: fxLock.roadmapId, title: 'Build REST API' },
          });
          if (existing.length === 0) {
            await tx.roadmapTask.create({
              data: {
                roadmapId: fxLock.roadmapId,
                title: 'Build REST API',
                description: 'Core backend skill',
                category: 'PROJECT', difficulty: 'MEDIUM',
                priority: 'HIGH',
                status: 'PENDING',
                source: 'GAP',
              },
            });
          }
          eventsOrder.push('w2-committed');
        });
      })(),
    ]);

    const lockTasks = await prisma.roadmapTask.findMany({ where: { roadmapId: fxLock.roadmapId } });
    check(
      'SELECT FOR UPDATE serializes writers & deduplicates tasks',
      eventsOrder.indexOf('w1-committed') < eventsOrder.indexOf('w2-acquired') && lockTasks.length === 1,
      `order=${eventsOrder.join('->')}, tasks=${lockTasks.length}`
    );

    // 3. Preservation of COMPLETED and VERIFIED tasks
    const fxPreserve = await createTestFixture('preserve', role.id);
    fixtures.push(fxPreserve);
    await prisma.roadmapTask.createMany({
      data: [
        {
          roadmapId: fxPreserve.roadmapId,
          title: 'Completed Task',
          description: 'Done',
          category: 'SKILL', difficulty: 'MEDIUM',
          priority: 'MEDIUM',
          status: 'COMPLETED',
          source: 'GAP',
        },
        {
          roadmapId: fxPreserve.roadmapId,
          title: 'Verified Task',
          description: 'Verified by GitHub',
          category: 'PROJECT', difficulty: 'MEDIUM',
          priority: 'HIGH',
          status: 'VERIFIED',
          source: 'GITHUB',
        },
      ],
    });

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "StudentProfile" WHERE id = ${fxPreserve.studentId} FOR UPDATE`;
      await tx.roadmapTask.deleteMany({
        where: { roadmapId: fxPreserve.roadmapId, status: { notIn: ['COMPLETED', 'VERIFIED'] } },
      });
    });

    const preserved = await prisma.roadmapTask.findMany({ where: { roadmapId: fxPreserve.roadmapId } });
    check(
      'COMPLETED and VERIFIED tasks preserved on refresh',
      preserved.length === 2 &&
        preserved.some((t) => t.status === 'COMPLETED') &&
        preserved.some((t) => t.status === 'VERIFIED'),
      `count=${preserved.length}`
    );

    // 4. Concurrent outbox claims using FOR UPDATE SKIP LOCKED
    const fxOutbox = await createTestFixture('outbox', role.id);
    fixtures.push(fxOutbox);
    const eventIds = Array.from({ length: 5 }, () => randomUUID());
    await prisma.roadmapSyncEvent.createMany({
      data: eventIds.map((id, idx) => ({
        id,
        sourceEventId: id,
        studentProfileId: fxOutbox.studentId,
        eventType: 'GITHUB_SYNC',
        status: 'PENDING',
      })),
    });

    const claimBatch = async (client, workerName) => {
      return client.$transaction(async (tx) => {
        const rows = await tx.$queryRaw`
          SELECT id FROM "RoadmapSyncEvent"
          WHERE "studentProfileId" = ${fxOutbox.studentId} AND status = 'PENDING'
          ORDER BY "createdAt" ASC
          LIMIT 2
          FOR UPDATE SKIP LOCKED
        `;
        if (rows.length === 0) return [];
        const ids = rows.map((r) => r.id);
        await tx.$executeRaw`
          UPDATE "RoadmapSyncEvent"
          SET status = 'PROCESSING', "claimedAt" = NOW()
          WHERE id = ANY(${ids}::text[])
        `;
        return ids;
      });
    };

    const claims = await Promise.all([
      claimBatch(pool[0], 'w0'),
      claimBatch(pool[1], 'w1'),
      claimBatch(pool[2], 'w2'),
    ]);
    const allClaimed = claims.flat();
    const uniqueClaimed = new Set(allClaimed);
    check(
      'FOR UPDATE SKIP LOCKED prevents outbox claim collisions',
      allClaimed.length === 5 && uniqueClaimed.size === 5,
      `claimed=${allClaimed.length}, unique=${uniqueClaimed.size}`
    );

    // 5. Expired PROCESSING claim recovery
    const expiredId = randomUUID();
    await prisma.roadmapSyncEvent.create({
      data: {
        id: expiredId,
        sourceEventId: expiredId,
        studentProfileId: fxOutbox.studentId,
        eventType: 'GITHUB_SYNC',
        status: 'PROCESSING',
        claimedAt: new Date(Date.now() - 10 * 60 * 1000),
      },
    });
    const recovered = await prisma.$queryRaw`
      SELECT id FROM "RoadmapSyncEvent"
      WHERE id = ${expiredId}
        AND (status = 'PENDING' OR (status = 'PROCESSING' AND "claimedAt" < NOW() - INTERVAL '5 minutes'))
      FOR UPDATE SKIP LOCKED
    `;
    check('Expired PROCESSING claim is recoverable', recovered.length === 1, `recovered=${recovered.length}`);

    // 6. Transaction rollback & Atomicity between evidence persistence and outbox insertion
    const fxAtom = await createTestFixture('atom', role.id);
    fixtures.push(fxAtom);
    let rolledBack = false;
    try {
      await prisma.$transaction(async (tx) => {
        await tx.careerAnalysis.create({
          data: {
            studentProfileId: fxAtom.studentId,
            careerRoleId: role.id,
            matchPercentage: 72,
          },
        });
        await tx.roadmapSyncEvent.create({
          data: {
            id: randomUUID(),
            sourceEventId: randomUUID(),
            studentProfileId: fxAtom.studentId,
            eventType: 'EVIDENCE_UPDATED',
            status: 'PENDING',
          },
        });
        throw new Error('Simulated failure after writes');
      });
    } catch {
      rolledBack = true;
    }
    const atomAnalyses = await prisma.careerAnalysis.count({ where: { studentProfileId: fxAtom.studentId } });
    const atomEvents = await prisma.roadmapSyncEvent.count({ where: { studentProfileId: fxAtom.studentId } });
    check(
      'Transaction rollback preserves atomicity (0 partial writes)',
      rolledBack && atomAnalyses === 0 && atomEvents === 0,
      `analyses=${atomAnalyses}, events=${atomEvents}`
    );

    // 7. Stress & Repeatability: 10 iterations x 5 concurrent workers
    const ITERATIONS = 10;
    const WORKERS = 5;
    let duplicateTasks = 0;
    let duplicateEvents = 0;
    let lostEvents = 0;
    let failedTx = 0;
    let claimCollisions = 0;

    for (let iter = 0; iter < ITERATIONS; iter++) {
      const fxStress = await createTestFixture(`stress-${iter}`, role.id);
      fixtures.push(fxStress);

      const workerResults = await Promise.allSettled(
        Array.from({ length: WORKERS }, (_, w) =>
          pool[w % pool.length].$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM "StudentProfile" WHERE id = ${fxStress.studentId} FOR UPDATE`;
            const existing = await tx.roadmapTask.findMany({
              where: { roadmapId: fxStress.roadmapId, title: 'Stress Task' },
            });
            if (existing.length === 0) {
              await tx.roadmapTask.create({
                data: {
                  roadmapId: fxStress.roadmapId,
                  title: 'Stress Task',
                  description: 'Stress',
                  category: 'SKILL', difficulty: 'MEDIUM',
                  priority: 'HIGH',
                  status: 'PENDING',
                  source: 'GAP',
                },
              });
            }
            await tx.roadmapSyncEvent.create({
              data: {
                id: randomUUID(),
                sourceEventId: randomUUID(),
                studentProfileId: fxStress.studentId,
                eventType: 'STRESS_EVENT',
                status: 'PENDING',
              },
            });
          })
        )
      );

      failedTx += workerResults.filter((r) => r.status === 'rejected').length;

      const tCount = await prisma.roadmapTask.count({ where: { roadmapId: fxStress.roadmapId } });
      if (tCount > 1) duplicateTasks += tCount - 1;

      const eCount = await prisma.roadmapSyncEvent.count({ where: { studentProfileId: fxStress.studentId } });
      if (eCount < WORKERS) lostEvents += WORKERS - eCount;
      if (eCount > WORKERS) duplicateEvents += eCount - WORKERS;

      const stressClaims = await Promise.all(
        Array.from({ length: WORKERS }, (_, w) =>
          pool[w % pool.length].$transaction(async (tx) => {
            const rows = await tx.$queryRaw`
              SELECT id FROM "RoadmapSyncEvent"
              WHERE "studentProfileId" = ${fxStress.studentId} AND status = 'PENDING'
              LIMIT 2
              FOR UPDATE SKIP LOCKED
            `;
            if (rows.length === 0) return [];
            const ids = rows.map((r) => r.id);
            await tx.$executeRaw`
              UPDATE "RoadmapSyncEvent"
              SET status = 'PROCESSING', "claimedAt" = NOW()
              WHERE id = ANY(${ids}::text[])
            `;
            return ids;
          })
        )
      );
      const flatClaims = stressClaims.flat();
      if (new Set(flatClaims).size !== flatClaims.length) {
        claimCollisions += flatClaims.length - new Set(flatClaims).size;
      }
    }

    check(
      `Stress test (${ITERATIONS} iterations x ${WORKERS} workers)`,
      duplicateTasks === 0 && duplicateEvents === 0 && lostEvents === 0 && failedTx === 0 && claimCollisions === 0,
      `dupTasks=${duplicateTasks}, dupEvents=${duplicateEvents}, lostEvents=${lostEvents}, failedTx=${failedTx}, collisions=${claimCollisions}`
    );

    const passed = results.filter((r) => r.ok).length;
    console.log(`\nSUMMARY: ${passed}/${results.length} checks passed.`);
    if (passed !== results.length) process.exitCode = 1;
  } finally {
    for (const fx of fixtures) {
      await cleanupFixture(fx).catch(() => {});
    }
    if (createdRoleId) {
      await prisma.careerRole.deleteMany({ where: { id: createdRoleId } }).catch(() => {});
    }
    await Promise.all(pool.map((c) => c.$disconnect()));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
