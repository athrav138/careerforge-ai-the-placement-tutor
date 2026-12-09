import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveStudentIdentityDisplay } from "../../src/lib/student-identity-display";

const sidebar = readFileSync(join(__dirname, "..", "..", "src", "components", "dashboard", "sidebar.tsx"), "utf8");

test("uses Neon Auth identity when the app session endpoint is unavailable", () => {
  expect(resolveStudentIdentityDisplay(null, { name: "Asha Student", email: "asha@example.com" })).toEqual({
    name: "Asha Student",
    email: "asha@example.com",
  });
});

test("prefers the linked app profile name and trims blank values", () => {
  expect(resolveStudentIdentityDisplay({ name: "  Asha Profile  ", email: "asha@example.com" }, { name: "Auth Name" })).toEqual({
    name: "Asha Profile",
    email: "asha@example.com",
  });
  expect(resolveStudentIdentityDisplay({ name: "  " }, { name: "Auth Name" }).name).toBe("Auth Name");
});

test("uses the account email prefix if neither identity has a display name", () => {
  expect(resolveStudentIdentityDisplay(null, { email: "asha@example.com" }).name).toBe("asha");
});

test("dashboard sidebar falls back to Neon Auth identity when the app user request fails", () => {
  expect(sidebar).toContain("authClient.useSession()");
  expect(sidebar).toContain("resolveStudentIdentityDisplay(session, authUser)");
});
