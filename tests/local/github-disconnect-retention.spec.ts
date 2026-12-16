import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rankCareerRoles } from "../../src/lib/career-role-matching";

const disconnectSource = readFileSync(
  join(process.cwd(), "src", "app", "api", "github", "disconnect", "route.ts"),
  "utf8",
);
const syncSource = readFileSync(
  join(process.cwd(), "src", "lib", "github-sync.ts"),
  "utf8",
);
const recommendationsSource = readFileSync(
  join(process.cwd(), "src", "lib", "career-role-recommendations.ts"),
  "utf8",
);
const statusSource = readFileSync(
  join(process.cwd(), "src", "app", "api", "github", "status", "route.ts"),
  "utf8",
);

test.describe("GitHub disconnect retention & reconnect reconciliation contract", () => {
  test("disconnect revokes token, clears credentials, and marks connection inactive instead of deleting history", () => {
    expect(disconnectSource).toContain("revokeAccessToken");
    expect(disconnectSource).toContain("prisma.gitHubConnection.update");
    expect(disconnectSource).not.toContain("prisma.gitHubConnection.delete");
    expect(disconnectSource).toContain('accessToken: ""');
    expect(disconnectSource).toContain("refreshToken: null");
    expect(disconnectSource).toContain("tokenExpiresAt: null");
    expect(disconnectSource).toContain("refreshTokenExpiresAt: null");
    expect(disconnectSource).toContain("githubUserId: null");
    expect(disconnectSource).toContain("isActive: false");
    expect(disconnectSource).toContain('syncStatus: "DISCONNECTED"');
  });

  test("status route reports disconnected state while surfacing retained historical data", () => {
    expect(statusSource).toContain('meta?.syncStatus === "DISCONNECTED"');
    expect(statusSource).toContain("connected: !isDisconnected");
    expect(statusSource).toContain("disconnected: isDisconnected");
    expect(statusSource).toContain("historicalDataRetained:");
  });

  test("sync rejects disconnected connections and account switching retains prior history while isolating active evidence", () => {
    expect(syncSource).toContain("!connection.isActive || !connection.accessToken");
    expect(syncSource).toContain("existing.username.toLowerCase() !== username.toLowerCase()");
    expect(syncSource).toContain("isAccessible: false");
    expect(syncSource).not.toContain("prisma.gitHubRepository.deleteMany({ where: { connectionId: existing.id } })");
    expect(syncSource).toContain("existingIdByRepositoryId");
  });

  test("Career Intelligence excludes disconnected/stale GitHub evidence from scoring", () => {
    expect(recommendationsSource).toContain(
      'profile.githubConnection?.isActive && ["SYNCED", "PARTIAL"].includes(profile.githubConnection.syncStatus)',
    );

    const roles = [
      { id: "role-1", title: "Backend Engineer", requiredSkills: ["TypeScript", "PostgreSQL"] },
    ];
    // Without disconnected GitHub evidence, no role match is produced
    const withoutGithub = rankCareerRoles(roles, {
      declaredSkills: [],
      assessedSkills: [],
      portfolioSkills: [],
      resumeSkills: [],
      evidence: [],
    });
    expect(withoutGithub).toEqual([]);

    // Active GitHub evidence only provides weak supporting credit, never verified proficiency
    const withActiveGithub = rankCareerRoles(roles, {
      declaredSkills: [],
      assessedSkills: [],
      portfolioSkills: [],
      resumeSkills: [],
      evidence: [{ name: "TypeScript", source: "GITHUB", score: 50 }],
    });
    expect(withActiveGithub).toHaveLength(1);
    expect(withActiveGithub[0].assessedSkills).toEqual([]);
    expect(withActiveGithub[0].declaredUnverifiedSkills).toEqual(["TypeScript"]);
  });
});
