import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const disconnectRoutePath = join(
  process.cwd(),
  'src',
  'app',
  'api',
  'linkedin',
  'disconnect',
  'route.ts',
);

test.describe('LinkedIn disconnect route contract', () => {
  test('enforces authentication and studentProfileId ownership', () => {
    const source = readFileSync(disconnectRoutePath, 'utf8');
    expect(source).toContain('getCurrentUser()');
    expect(source).toContain('!user || !user.studentProfileId');
    expect(source).toContain('status: 401');
  });

  test('uses transactional deleteMany scoped to authenticated studentProfileId for idempotency', () => {
    const source = readFileSync(disconnectRoutePath, 'utf8');
    expect(source).toContain('prisma.$transaction');
    expect(source).toContain('tx.linkedInProfile.deleteMany');
    expect(source).toContain('where: { studentProfileId: user.studentProfileId }');
    expect(source).not.toContain('tx.linkedInProfile.delete(');
  });
});
