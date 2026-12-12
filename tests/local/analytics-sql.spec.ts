import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

test.describe("Analytics PostgreSQL SQL identifier quoting", () => {
  const routePath = path.resolve(process.cwd(), "src/app/api/analytics/route.ts");
  const source = fs.readFileSync(routePath, "utf8");

  test("all completedAt and createdAt references inside raw SQL are double-quoted", () => {
    const rawBlocks = [...source.matchAll(/prisma\.\$queryRaw[\s\S]*?`([\s\S]*?)`/g)].map((m) => m[1]);
    expect(rawBlocks.length).toBe(2);

    for (const sql of rawBlocks) {
      // No unquoted completedAt or createdAt
      expect(sql).not.toMatch(/(?<!")completedAt(?!")/);
      expect(sql).not.toMatch(/(?<!")createdAt(?!")/);
    }
  });

  test("preserves authentication check and parameterized queries", () => {
    expect(source).toContain('if (!user?.studentProfileId)');
    expect(source).toContain('status: 401');
    expect(source).toContain('${user.studentProfileId}');
  });
});
