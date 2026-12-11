import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const seedSource = readFileSync(join(__dirname, "..", "..", "prisma", "seed.mjs"), "utf8");

test("missing canonical skills receive stable IDs derived from their canonical keys", () => {
  expect(seedSource).toContain('"seed-skill-" + skill.key');
  expect(seedSource).not.toContain("randomUUID");
});
