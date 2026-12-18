import { expect, test } from "@playwright/test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const projectRoot = join(__dirname, "..", "..");
const srcRoot = join(projectRoot, "src");

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function findUseServerFiles(): string[] {
  return collectSourceFiles(srcRoot).filter((filePath) => {
    const content = readFileSync(filePath, "utf8");
    return /^\s*["']use server["']\s*;?/m.test(content);
  });
}

test.describe("Server Actions security regression", () => {
  test("vulnerable unauthenticated getData Server Action file is removed", () => {
    const legacyActionsPath = join(srcRoot, "app", "actions.ts");
    expect(existsSync(legacyActionsPath)).toBe(false);
  });

  test("no source file exports or references getData or unauthenticated prisma.user.findMany", () => {
    const sourceFiles = collectSourceFiles(srcRoot);
    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, "utf8");
      expect(content, `${filePath} must not export getData`).not.toMatch(/export\s+(?:async\s+)?function\s+getData\b/);
      expect(content, `${filePath} must not query prisma.user.findMany`).not.toMatch(/prisma\.user\.findMany\s*\(/);
    }
  });

  test("all remaining 'use server' modules are auth-only or require getCurrentUser() with no cross-user queries", () => {
    const useServerFiles = findUseServerFiles();
    expect(useServerFiles.length).toBeGreaterThan(0);

    for (const filePath of useServerFiles) {
      const relative = filePath.replace(projectRoot + "\\", "").replace(/\\/g, "/");
      const content = readFileSync(filePath, "utf8");

      if (relative === "src/app/login/actions.ts") {
        // Public authentication actions delegate exclusively to Neon Auth and must not query Prisma directly.
        expect(content).toContain("getNeonAuth()");
        expect(content).not.toMatch(/\bprisma\./);
        continue;
      }

      // Any non-login Server Action must enforce server-side session identity and never list all users.
      expect(content, `${relative} must call getCurrentUser()`).toMatch(/\bgetCurrentUser\s*\(/);
      expect(content, `${relative} must not query all users`).not.toMatch(/prisma\.user\.findMany\s*\(/);
    }
  });
});
