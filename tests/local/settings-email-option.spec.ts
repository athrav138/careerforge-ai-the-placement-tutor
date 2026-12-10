import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const settingsPage = readFileSync(
  join(__dirname, "..", "..", "src", "app", "dashboard", "settings", "page.tsx"),
  "utf8",
);

test("settings shows the account email but does not offer changing it", () => {
  expect(settingsPage).toContain(">Email</dt>");
  expect(settingsPage).not.toContain("New email");
  expect(settingsPage).not.toContain("Request email change");
  expect(settingsPage).not.toContain("changeEmail");
});
