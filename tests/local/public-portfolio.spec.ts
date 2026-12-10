import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { safePortfolioUrl } from "../../src/lib/public-portfolio-urls";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("public portfolio links only accept HTTP and HTTPS destinations", () => {
  expect(safePortfolioUrl("https://github.com/student")).toBe("https://github.com/student");
  expect(safePortfolioUrl("http://localhost:3000/demo")).toBe("http://localhost:3000/demo");
  expect(safePortfolioUrl("javascript:alert(1)")).toBeNull();
  expect(safePortfolioUrl("data:text/html,unsafe")).toBeNull();
  expect(safePortfolioUrl("not a URL")).toBeNull();
  expect(safePortfolioUrl(null)).toBeNull();
});

test("public portfolio data is queried only for profiles marked PUBLIC and selects safe fields", () => {
  const source = read("src/lib/public-portfolio.ts");
  expect(source).toContain('where: { id: profileId, portfolioVisibility: "PUBLIC" }');
  expect(source).toContain('where: { status: "COMPLETED" }');
  expect(source).toContain("skillsDemonstrated: true");
  expect(source).not.toContain("email: true");
  expect(source).not.toContain("phone: true");
  expect(source).not.toContain("resume:");
});

test("portfolio module exposes the generated share link only while public", () => {
  const portfolioPage = read("src/app/dashboard/portfolio/page.tsx");
  const shareRoute = read("src/app/api/portfolio/share/route.ts");
  const publicPage = read("src/app/portfolio/[profileId]/page.tsx");
  const proxy = read("src/proxy.ts");
  expect(portfolioPage).toContain('fetch("/api/portfolio/share"');
  expect(portfolioPage).toContain("Copy link");
  expect(portfolioPage).toContain("Preview");
  expect(shareRoute).toContain('preferences.portfolioVisibility === "PUBLIC"');
  expect(publicPage).toContain("getPublicPortfolio(profileId)");
  expect(publicPage).toContain("if (!portfolio) notFound()");
  expect(proxy).not.toContain('"/portfolio/:path*"');
});
