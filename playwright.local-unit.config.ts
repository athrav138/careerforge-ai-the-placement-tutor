import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/local",
  testIgnore: ["**/action-center-transaction.spec.ts"],
  fullyParallel: false,
  workers: 1,
  reporter: "list",
});
