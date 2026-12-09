// Pure project-evaluation model for GitHub portfolio intelligence.
// Produces a transparent score with human-readable reasons — never a black box.

export interface ProjectScoreInput {
  name: string;
  description: string | null;
  topics: string[];
  primaryLanguage: string | null;
  languages: Record<string, number> | null;
  stars: number;
  forks: number;
  watchers?: number;
  openIssues?: number;
  hasReadme: boolean;
  readmeLength: number | null;
  hasLicense: boolean;
  isFork: boolean;
  isArchived: boolean;
  pushedAt: string | Date | null;
  createdAt: string | Date;
  homepageUrl?: string | null;
  readmeMissingSections?: string[];
}

export interface ProjectEvaluation {
  score: number; // 0-100, portfolio-quality estimate — NOT an official metric
  grade: "STRONG" | "SOLID" | "PROMISING" | "NEEDS_WORK";
  reasons: string[];
  missing: string[];
  improvements: string[];
  isFork: boolean;
}

function daysSince(date: string | Date | null | undefined): number {
  if (!date) return Number.POSITIVE_INFINITY;
  return (Date.now() - new Date(date).getTime()) / (24 * 60 * 60 * 1000);
}

export function evaluateProject(input: ProjectScoreInput): ProjectEvaluation {
  let score = 0;
  const reasons: string[] = [];
  const missing: string[] = [];
  const improvements: string[] = [];

  // Documentation (0-25)
  if (input.hasReadme) {
    score += 12;
    reasons.push("Has a README");
    if ((input.readmeLength ?? 0) > 800) {
      score += 8;
      reasons.push("Substantial README content");
    } else if ((input.readmeLength ?? 0) > 200) {
      score += 4;
      reasons.push("README present but short");
      improvements.push("Expand the README with purpose, setup, and usage sections.");
    } else {
      improvements.push("README is minimal — add purpose, installation, and usage instructions.");
    }
  } else {
    missing.push("README");
    improvements.push("Add a README explaining what the project does and how to run it.");
  }
  if (input.hasLicense) {
    score += 5;
    reasons.push("Includes a license");
  } else {
    missing.push("License");
    improvements.push("Add an open-source license to clarify reuse terms.");
  }

  // Description & organization (0-15)
  if (input.description && input.description.trim().length > 20) {
    score += 8;
    reasons.push("Clear project description");
  } else {
    missing.push("Description");
    improvements.push("Write a concise description of the problem the project solves.");
  }
  if (input.topics.length >= 2) {
    score += 4;
    reasons.push(`${input.topics.length} topics improve discoverability`);
  } else if (input.topics.length === 1) {
    score += 2;
  } else {
    improvements.push("Add GitHub topics so the project is discoverable.");
  }

  // Technical substance (0-25)
  const languageCount = input.languages ? Object.keys(input.languages).length : input.primaryLanguage ? 1 : 0;
  if (languageCount >= 3) {
    score += 10;
    reasons.push(`${languageCount} languages detected`);
  } else if (languageCount >= 1) {
    score += 5;
  } else {
    missing.push("Detectable code");
  }
  if (input.homepageUrl) {
    score += 6;
    reasons.push("Live demo / homepage linked");
  } else {
    improvements.push("Link a live demo or deployed homepage if one exists.");
  }
  if ((input.watchers ?? 0) > 0 || input.stars > 0 || input.forks > 0) {
    score += Math.min(9, input.stars + input.forks);
    if (input.stars > 0) reasons.push(`${input.stars} star${input.stars === 1 ? "" : "s"}`);
  }

  // Activity & originality (0-20)
  const pushAge = daysSince(input.pushedAt);
  if (pushAge <= 90) {
    score += 8;
    reasons.push("Active within the last 90 days");
  } else if (pushAge <= 365) {
    score += 4;
    reasons.push("Active within the last year");
  } else {
    missing.push("Recent activity");
    improvements.push("Push recent improvements or document the project's current state.");
  }
  const repoAgeDays = daysSince(input.createdAt);
  if (repoAgeDays > 14) {
    score += 4;
    reasons.push("Not a same-day throwaway repository");
  }
  if (input.isFork) {
    // Forks are not penalized to zero — they can demonstrate learning — but
    // they must not outrank original work on originality evidence alone.
    score = Math.max(0, score - 10);
    reasons.push("Forked repository — original contribution unclear");
    improvements.push("If this fork contains your work, describe your specific contributions in the README.");
  } else {
    score += 6;
    reasons.push("Original repository");
  }
  if (input.isArchived) {
    score = Math.max(0, score - 5);
    missing.push("Active maintenance");
  }

  // README documentation depth (0-15)
  if (input.readmeMissingSections && input.readmeMissingSections.length > 0) {
    const present = 10 - Math.min(10, input.readmeMissingSections.length);
    score += Math.round((present / 10) * 15);
    if (input.readmeMissingSections.length <= 3) {
      reasons.push("README covers most key sections");
    }
    for (const section of input.readmeMissingSections.slice(0, 3)) {
      improvements.push(`README could add a ${section} section.`);
    }
  } else if (input.hasReadme) {
    score += 15;
    reasons.push("README covers key documentation sections");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade: ProjectEvaluation["grade"] =
    score >= 75 ? "STRONG" : score >= 55 ? "SOLID" : score >= 35 ? "PROMISING" : "NEEDS_WORK";

  return { score, grade, reasons, missing, improvements, isFork: input.isFork };
}
