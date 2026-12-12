import { normalizeSkillName } from "@/lib/skill-normalization";
import { careerHeadlineScore } from "@/lib/career-analysis-compat";

export type ProfileQualitySeverity = "HIGH" | "MEDIUM" | "LOW";
export type ProfileQualityStatus = "STRONG" | "NEEDS_IMPROVEMENT" | "MISSING_DATA" | "NOT_APPLICABLE";
export type ProfileSkillEvidenceState = "ASSESSED" | "DECLARED" | "UNVERIFIED" | "MISSING";

export type ProfileQualityMetric = {
  label: string;
  value: string;
  note?: string;
};

export type ProfileQualityIssue = {
  id: string;
  severity: ProfileQualitySeverity;
  title: string;
  detail: string;
  href: string;
};

export type ProfileQualityCategory = {
  key:
    | "completeness"
    | "presentation"
    | "skills"
    | "projects"
    | "careerAlignment"
    | "resumeConsistency"
    | "linkedinConsistency";
  label: string;
  score: number;
  status: ProfileQualityStatus;
  summary: string;
  metrics: ProfileQualityMetric[];
  strengths: string[];
  issues: ProfileQualityIssue[];
};

export type ProfileOptimizerDeclaredSkill = {
  id: string;
  name: string;
  category: string | null;
  declaredLevel: string | null;
  assessed: boolean;
  measuredScore: number | null;
};

export type ProfileOptimizerRoleSkill = {
  skillId: string;
  name: string;
  declared: boolean;
  assessed: boolean;
  measuredScore: number | null;
  required: boolean;
  importance: string | null;
  mandatory: boolean;
  severity: string;
  priority: string;
};

export type ProfileOptimizerProject = {
  id: string;
  title: string;
  description: string | null;
  problemStatement: string | null;
  proposedSolution: string | null;
  technologies: string[];
  skillsDemonstrated: string[];
  outcomes: string[];
  learningOutcomes: string[];
  contribution: string | null;
  status: string;
  featured: boolean;
  isPublic: boolean;
  repositoryUrl: string | null;
  demoUrl: string | null;
  completedAt: string | null;
};

export type ProfileQualityInput = {
  targetRole: string | null;
  targetCareerId: string | null;
  profile: {
    headline: string | null;
    summary: string | null;
    careerGoal: string | null;
    degree: string | null;
    branch: string | null;
    graduationYear: number | null;
    preferredDomain: string | null;
    preferredJobType: string | null;
    programmingLanguages: string | null;
    frameworks: string | null;
    databases: string | null;
    tools: string | null;
    certifications: string | null;
    projectsText: string | null;
    experienceText: string | null;
  };
  declaredSkills: ProfileOptimizerDeclaredSkill[];
  roleSkills: ProfileOptimizerRoleSkill[];
  skillCoverage: {
    requiredSkillCount: number;
    assessedRequiredSkillCount: number;
    coveragePercentage: number | null;
    highPriorityCount: number;
  } | null;
  evidenceSkills: {
    resume: string[];
    linkedin: string[];
    github: string[];
    projects: string[];
    assessed: string[];
  };
  resume: {
    id: string;
    fileName: string;
    status: string;
    analyzed: boolean;
    atsScore: number | null;
    sectionScore: number | null;
    detectedSkills: string[];
    matchedSkills: string[];
    missingSkills: string[];
    analyzedAt: string | null;
  } | null;
  linkedin: {
    headline: string | null;
    about: string | null;
    skills: string[];
    experienceCount: number;
    educationCount: number;
    lastSyncedAt: string | null;
  } | null;
  github: {
    username: string;
    publicRepositoryCount: number;
    repositoriesWithReadme: number;
    skillEvidenceCount: number;
    lastSyncedAt: string | null;
  } | null;
  portfolio: {
    available: boolean;
    headline: string | null;
    summary: string | null;
    showcasedSkillIds: string[];
    projects: ProfileOptimizerProject[];
  } | null;
  portfolioCapabilities?: {
    fields: boolean;
    projects: boolean;
    skills: boolean;
  };
  completedProjects: {
    title: string;
    summary: string | null;
    skillsDemonstrated: string[];
  }[];
  careerAnalysis: {
    matchPercentage: number;
    evidenceMatchScore?: number | null;
    declaredSkillCoverage?: number | null;
    scoringVersion?: string | null;
    matchedSkills: string[];
    missingSkills: string[];
    analyzedAt: string | null;
  } | null;
};

export type ProfileOptimizerSkillRow = {
  name: string;
  skillId: string;
  evidenceState: ProfileSkillEvidenceState;
  measuredScore: number | null;
  required: boolean;
  priority: string;
  sources: string[];
};

export type ProfileQualityReport = {
  score: number;
  computedAt: string;
  targetRole: string | null;
  targetCareerId: string | null;
  categories: ProfileQualityCategory[];
  strengths: string[];
  missingEvidence: string[];
  recommendations: ProfileQualityIssue[];
  skills: ProfileOptimizerSkillRow[];
  editable: {
    headline: string;
    summary: string;
    skills: ProfileOptimizerDeclaredSkill[];
    showcasedSkillIds: string[];
    projects: ProfileOptimizerProject[];
  };
  sources: {
    profile: boolean;
    resume: boolean;
    github: boolean;
    linkedin: boolean;
    portfolio: boolean;
    assessedSkills: boolean;
  };
  schema: {
    portfolioAvailable: boolean;
    portfolioFieldsAvailable: boolean;
    portfolioProjectsAvailable: boolean;
    portfolioSkillsAvailable: boolean;
  };
};

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
const clean = (value: string | null | undefined) => value?.trim() ?? "";
const wordCount = (value: string) => value.trim().split(/\s+/).filter(Boolean).length;

function hasSubstantiveText(value: string | null | undefined, minimumWords = 4) {
  const text = clean(value);
  return text.length >= minimumWords * 3 && wordCount(text) >= minimumWords;
}

function containsSkill(text: string, skillName: string) {
  const normalizedText = normalizeSkillName(text);
  const normalizedSkill = normalizeSkillName(skillName);
  if (!normalizedSkill) return false;
  if (normalizedSkill.length <= 2) {
    return new RegExp(`(^|[^a-z0-9+#.])${normalizedSkill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^a-z0-9+#.])`, "i").test(normalizedText);
  }
  return normalizedText.includes(normalizedSkill);
}

function evidenceSourcesFor(skillName: string, input: ProfileQualityInput) {
  const sources: string[] = [];
  const normalized = normalizeSkillName(skillName);
  const has = (names: string[]) => names.some((name) => normalizeSkillName(name) === normalized || containsSkill(name, skillName));
  if (has(input.evidenceSkills.resume)) sources.push("RESUME");
  if (has(input.evidenceSkills.linkedin)) sources.push("LINKEDIN");
  if (has(input.evidenceSkills.github)) sources.push("GITHUB");
  if (has(input.evidenceSkills.projects)) sources.push("PROJECT");
  if (has(input.evidenceSkills.assessed)) sources.push("ASSESSED");
  return sources;
}

function isGenericLanguage(value: string | null | undefined) {
  return /\b(hard[- ]?working|passionate|dedicated|team player|fast learner|results[- ]driven|go[- ]?getter|self[- ]?motivated|proactive|dynamic professional)\b/i.test(clean(value));
}

function statusFor(score: number, missing = false): ProfileQualityStatus {
  if (missing) return "MISSING_DATA";
  if (score >= 80) return "STRONG";
  if (score >= 30) return "NEEDS_IMPROVEMENT";
  return "MISSING_DATA";
}

function categorySummary(status: ProfileQualityStatus, fallback: string) {
  if (status === "STRONG") return "This area is well supported by the evidence currently available.";
  if (status === "NOT_APPLICABLE") return "There is not enough role-specific evidence to score this area yet.";
  if (status === "MISSING_DATA") return "Required evidence is missing; this is an information gap, not proof of a weakness.";
  return fallback;
}

function issue(id: string, severity: ProfileQualitySeverity, title: string, detail: string, href: string): ProfileQualityIssue {
  return { id, severity, title, detail, href };
}

function projectQualityScore(project: ProfileOptimizerProject) {
  let score = 0;
  if (hasSubstantiveText(project.description, 8)) score += 20;
  if (hasSubstantiveText(project.problemStatement, 4)) score += 15;
  if (hasSubstantiveText(project.proposedSolution, 4)) score += 15;
  if (project.technologies.length > 0) score += 15;
  if (project.skillsDemonstrated.length > 0) score += 10;
  if (project.outcomes.length > 0 || project.learningOutcomes.length > 0) score += 15;
  if (project.status === "COMPLETED") score += 5;
  if (project.repositoryUrl || project.demoUrl) score += 5;
  return score;
}

function buildSkillRows(input: ProfileQualityInput): ProfileOptimizerSkillRow[] {
  const rows = new Map<string, ProfileOptimizerSkillRow>();

  for (const skill of input.declaredSkills) {
    const sources = evidenceSourcesFor(skill.name, input).filter((source) => source !== "ASSESSED");
    const assessed = skill.assessed || input.evidenceSkills.assessed.some((name) => normalizeSkillName(name) === normalizeSkillName(skill.name));
    rows.set(skill.id, {
      name: skill.name,
      skillId: skill.id,
      evidenceState: assessed ? "ASSESSED" : sources.length ? "DECLARED" : "UNVERIFIED",
      measuredScore: skill.measuredScore,
      required: input.roleSkills.some((role) => role.skillId === skill.id && role.required),
      priority: input.roleSkills.find((role) => role.skillId === skill.id)?.priority ?? "LOW",
      sources,
    });
  }

  for (const skill of input.roleSkills.filter((item) => item.required && !rows.has(item.skillId))) {
    const sources = evidenceSourcesFor(skill.name, input).filter((source) => source !== "ASSESSED");
    rows.set(skill.skillId, {
      name: skill.name,
      skillId: skill.skillId,
      evidenceState: skill.assessed ? "ASSESSED" : skill.declared || sources.length ? "DECLARED" : "MISSING",
      measuredScore: skill.measuredScore,
      required: true,
      priority: skill.priority,
      sources,
    });
  }

  return [...rows.values()].sort((a, b) => {
    const stateOrder = { ASSESSED: 0, DECLARED: 1, UNVERIFIED: 2, MISSING: 3 } as const;
    return stateOrder[a.evidenceState] - stateOrder[b.evidenceState]
      || Number(b.required) - Number(a.required)
      || a.name.localeCompare(b.name);
  }).slice(0, 24);
}

export function analyzeProfileQuality(input: ProfileQualityInput): ProfileQualityReport {
  const profileText = [
    input.profile.careerGoal,
    input.profile.preferredDomain,
    input.profile.preferredJobType,
    input.profile.programmingLanguages,
    input.profile.frameworks,
    input.profile.databases,
    input.profile.tools,
    input.profile.certifications,
    input.profile.projectsText,
    input.profile.experienceText,
  ].map(clean).join(" ");
  const portfolioProjects = input.portfolio?.projects ?? [];
  const portfolioAvailable = Boolean(input.portfolio?.available);
  const headline = clean(input.portfolio?.headline) || clean(input.linkedin?.headline);
  const summary = clean(input.portfolio?.summary) || clean(input.profile.careerGoal) || clean(input.linkedin?.about);
  const requiredSkills = input.roleSkills.filter((skill) => skill.required);
  const assessedRequired = requiredSkills.filter((skill) => skill.assessed).length;
  const declaredRequired = requiredSkills.filter((skill) => skill.declared).length;
  const supportedRequired = requiredSkills.filter((skill) => {
    const sources = evidenceSourcesFor(skill.name, input);
    return sources.length > 0 || skill.assessed;
  }).length;
  const missingRoleEvidence = requiredSkills.filter((skill) => !skill.declared && !skill.assessed && evidenceSourcesFor(skill.name, input).length === 0);
  const unverifiedDeclared = input.declaredSkills.filter((skill) => !skill.assessed && evidenceSourcesFor(skill.name, input).length === 0);
  const resumeSkills = input.resume?.detectedSkills ?? [];
  const resumeOnlySkills = resumeSkills.filter((skill) => !input.declaredSkills.some((declared) => normalizeSkillName(declared.name) === normalizeSkillName(skill)));
  const linkedinOnlySkills = (input.linkedin?.skills ?? []).filter((skill) => !input.declaredSkills.some((declared) => normalizeSkillName(declared.name) === normalizeSkillName(skill)));
  const skillRows = buildSkillRows(input);
  const completedEvidenceCount = input.completedProjects.length + portfolioProjects.filter((project) => project.status === "COMPLETED").length;
  const projectScores = portfolioProjects.map(projectQualityScore);
  const averageProjectScore = projectScores.length ? projectScores.reduce((sum, score) => sum + score, 0) / projectScores.length : 0;

  const completenessChecks = [
    { label: "Target role", done: Boolean(input.targetRole), weight: 14 },
    { label: "Education", done: Boolean(input.profile.degree || input.profile.branch || input.profile.graduationYear), weight: 10 },
    { label: "Declared skills", done: input.declaredSkills.length > 0, weight: 18 },
    { label: "Professional summary", done: hasSubstantiveText(summary, 12), weight: 12 },
    { label: "Project evidence", done: portfolioProjects.length > 0 || input.completedProjects.length > 0 || (input.github?.publicRepositoryCount ?? 0) > 0, weight: 16 },
    { label: "Resume", done: Boolean(input.resume), weight: 10 },
    { label: "Public profile evidence", done: Boolean(input.linkedin || input.github), weight: 10 },
    { label: "Experience or certifications", done: hasSubstantiveText(input.profile.experienceText, 5) || hasSubstantiveText(input.profile.certifications, 2), weight: 10 },
  ];
  const completenessTotal = completenessChecks.reduce((sum, item) => sum + item.weight, 0);
  const completenessScore = clamp(completenessChecks.reduce((sum, item) => sum + (item.done ? item.weight : 0), 0) * 100 / completenessTotal);
  const completenessIssues: ProfileQualityIssue[] = [];
  if (!input.targetRole) completenessIssues.push(issue("target-role", "HIGH", "Choose a target role", "Career alignment, skill coverage, and resume recommendations need a selected role.", "/dashboard/career"));
  if (!input.profile.degree && !input.profile.branch && !input.profile.graduationYear) completenessIssues.push(issue("education", "MEDIUM", "Add education details", "Education is missing from the profile evidence used for your professional story.", "/dashboard/profile"));
  if (input.declaredSkills.length === 0) completenessIssues.push(issue("skills", "HIGH", "Add your skills", "No declared skills are available for role matching or evidence review.", "/dashboard/profile"));
  if (!hasSubstantiveText(summary, 12)) completenessIssues.push(issue("summary", "MEDIUM", "Write a professional summary", "A concise summary helps recruiters and the optimizer understand your focus.", portfolioAvailable ? "/dashboard/portfolio" : "/dashboard/profile"));
  if (portfolioProjects.length === 0 && input.completedProjects.length === 0) completenessIssues.push(issue("projects", "HIGH", "Add project evidence", "Projects are the strongest way to demonstrate skills beyond self-declared lists.", "/dashboard/portfolio"));
  if (!input.resume) completenessIssues.push(issue("resume", "HIGH", "Upload a resume", "A resume provides another evidence source for consistency checks and ATS feedback.", "/dashboard/resume"));
  if (!input.linkedin && !input.github) completenessIssues.push(issue("public-evidence", "MEDIUM", "Connect public evidence", "GitHub or LinkedIn evidence makes your profile easier to verify.", "/dashboard/github"));

  const presentationScoreParts = [
    { label: "Portfolio headline", value: hasSubstantiveText(input.portfolio?.headline, 3) ? 30 : hasSubstantiveText(headline, 3) ? 18 : 0, max: 30 },
    { label: "Portfolio summary", value: hasSubstantiveText(input.portfolio?.summary, 12) ? 30 : hasSubstantiveText(summary, 12) ? 18 : 0, max: 30 },
    { label: "LinkedIn headline", value: hasSubstantiveText(input.linkedin?.headline, 3) ? 15 : 0, max: 15 },
    { label: "LinkedIn about", value: hasSubstantiveText(input.linkedin?.about, 12) ? 15 : 0, max: 15 },
    { label: "Specific language", value: isGenericLanguage(headline) || isGenericLanguage(summary) ? 0 : 10, max: 10 },
  ];
  const presentationScore = clamp(presentationScoreParts.reduce((sum, item) => sum + item.value, 0));
  const presentationIssues: ProfileQualityIssue[] = [];
  if (!hasSubstantiveText(input.portfolio?.headline, 3)) presentationIssues.push(issue("headline", "MEDIUM", "Add a professional headline", "A specific headline should name your target direction and strongest evidence, not a generic title.", "/dashboard/portfolio"));
  if (!hasSubstantiveText(input.portfolio?.summary, 12)) presentationIssues.push(issue("portfolio-summary", "MEDIUM", "Improve your professional summary", "Use verified skills, education, and project evidence in a concise summary.", "/dashboard/portfolio"));
  if (isGenericLanguage(headline) || isGenericLanguage(summary)) presentationIssues.push(issue("generic-language", "LOW", "Replace generic profile language", "Phrases such as hardworking or passionate are less persuasive than concrete skills and evidence.", "/dashboard/portfolio"));
  if (input.linkedin && (!hasSubstantiveText(input.linkedin.headline, 3) || !hasSubstantiveText(input.linkedin.about, 12))) presentationIssues.push(issue("linkedin-story", "LOW", "Strengthen LinkedIn presentation", "Add a specific headline and About section, then re-import the profile if needed.", "/dashboard/linkedin"));

  const coverageScore = input.skillCoverage?.coveragePercentage ?? (requiredSkills.length ? Math.round((assessedRequired / requiredSkills.length) * 100) : null);
  const skillEvidenceScore = requiredSkills.length
    ? Math.round(((assessedRequired * 0.65) + (supportedRequired * 0.35)) / requiredSkills.length * 100)
    : input.declaredSkills.length
      ? Math.round((input.declaredSkills.filter((skill) => skill.assessed).length / Math.max(1, input.declaredSkills.length)) * 70)
      : 0;
  const skillsScore = requiredSkills.length ? skillEvidenceScore : input.declaredSkills.length ? Math.min(75, skillEvidenceScore + 15) : 0;
  const skillsIssues: ProfileQualityIssue[] = [];
  if (missingRoleEvidence.length > 0) skillsIssues.push(issue("missing-role-evidence", "HIGH", "Add evidence for required skills", `${missingRoleEvidence.slice(0, 4).map((skill) => skill.name).join(", ")}${missingRoleEvidence.length > 4 ? ` and ${missingRoleEvidence.length - 4} more` : ""} ${missingRoleEvidence.length === 1 ? "has" : "have"} no declared or assessed evidence yet.`, "/dashboard/skills"));
  if (unverifiedDeclared.length > 0) skillsIssues.push(issue("unverified-skills", "MEDIUM", "Verify declared-only skills", `${unverifiedDeclared.slice(0, 4).map((skill) => skill.name).join(", ")}${unverifiedDeclared.length > 4 ? ` and ${unverifiedDeclared.length - 4} more` : ""} ${unverifiedDeclared.length === 1 ? "is" : "are"} declared without supporting evidence.`, "/dashboard/skills"));
  if (input.declaredSkills.length === 0) skillsIssues.push(issue("no-declared-skills", "HIGH", "Declare your skills", "Declared skills are needed before role coverage can be calculated.", "/dashboard/profile"));

  const projectEvidenceScore = clamp(
    Math.min(35, portfolioProjects.length * 12 + Math.min(12, input.completedProjects.length * 6))
    + (portfolioProjects.length ? Math.round(averageProjectScore * 0.35) : 0)
    + (input.github ? Math.min(20, (input.github.repositoriesWithReadme / Math.max(1, input.github.publicRepositoryCount)) * 20) : 0)
    + (portfolioProjects.some((project) => project.outcomes.length || project.learningOutcomes.length) ? 10 : 0),
  );
  const projectIssues: ProfileQualityIssue[] = [];
  const thinProjects = portfolioProjects.filter((project) => projectQualityScore(project) < 45);
  if (portfolioProjects.length === 0 && input.completedProjects.length === 0) projectIssues.push(issue("no-projects", "HIGH", "Add project evidence", "Add at least one project with problem, solution, technologies, and outcome details.", "/dashboard/portfolio"));
  if (thinProjects.length > 0) projectIssues.push(issue("thin-projects", "MEDIUM", "Expand project descriptions", `${thinProjects.length} portfolio project${thinProjects.length === 1 ? " is" : "s are"} missing details that make the work verifiable.`, "/dashboard/portfolio"));
  if (input.github && input.github.publicRepositoryCount > 0 && input.github.repositoriesWithReadme < input.github.publicRepositoryCount) projectIssues.push(issue("github-readmes", "LOW", "Document public repositories", "READMEs make repository evidence easier for recruiters and the optimizer to evaluate.", "/dashboard/github"));

  const roleAlignmentScore = !input.targetRole
    ? 0
    : clamp(
        (input.careerAnalysis ? careerHeadlineScore(input.careerAnalysis).score * 0.45 : 0)
        + (requiredSkills.length ? ((assessedRequired / requiredSkills.length) * 35) + (declaredRequired / requiredSkills.length) * 20 : 20)
        + (hasSubstantiveText(headline, 3) || hasSubstantiveText(summary, 12) ? 15 : 0),
      );
  const careerIssues: ProfileQualityIssue[] = [];
  if (!input.targetRole) careerIssues.push(issue("no-target-role", "HIGH", "Select a target career", "Without a target role, profile suggestions cannot be role-specific.", "/dashboard/career"));
  if (missingRoleEvidence.length > 0) careerIssues.push(issue("role-evidence", "HIGH", "Close missing role evidence", "Missing evidence means the profile does not currently show proof; it does not prove you lack the skill.", "/dashboard/skills"));
  if (!input.careerAnalysis) careerIssues.push(issue("no-career-analysis", "MEDIUM", "Run a career analysis", "A saved career analysis provides a transparent matched/missing skill baseline.", "/dashboard/career"));
  if (resumeOnlySkills.length > 0 || linkedinOnlySkills.length > 0) careerIssues.push(issue("cross-source-skills", "LOW", "Reconcile skills across sources", "Some skills appear in resumes or LinkedIn but are not declared in your profile.", "/dashboard/profile"));

  const resumeScore = !input.resume
    ? 0
    : !input.resume.analyzed
      ? 25
      : clamp((input.resume.atsScore ?? 0) * 0.55 + (input.resume.sectionScore ?? 0) * 0.25 + (resumeSkills.length ? Math.min(20, (input.resume.matchedSkills.length / Math.max(1, input.resume.matchedSkills.length + input.resume.missingSkills.length)) * 20) : 10));
  const resumeIssues: ProfileQualityIssue[] = [];
  if (!input.resume) resumeIssues.push(issue("resume-missing", "HIGH", "Upload a resume", "Resume analysis adds an independent evidence source for consistency checks.", "/dashboard/resume"));
  else if (!input.resume.analyzed) resumeIssues.push(issue("resume-un analyzed", "MEDIUM", "Analyze your latest resume", "The resume exists but has no completed ATS analysis yet.", "/dashboard/resume"));
  else {
    if ((input.resume.atsScore ?? 100) < 70) resumeIssues.push(issue("resume-ats", "MEDIUM", "Improve resume ATS coverage", `Your latest ATS score is ${input.resume.atsScore ?? "not available"}%.`, "/dashboard/resume"));
    if (resumeOnlySkills.length > 0) resumeIssues.push(issue("resume-profile-skills", "LOW", "Reconcile resume-only skills", `${resumeOnlySkills.slice(0, 3).join(", ")} appear in resume evidence but are not declared in your profile.`, "/dashboard/resume"));
    if (input.resume.missingSkills.length > 0) resumeIssues.push(issue("resume-role-skills", "LOW", "Review missing role keywords", `${input.resume.missingSkills.slice(0, 3).join(", ")} are not visible in the latest resume analysis.`, "/dashboard/resume"));
  }

  const linkedinScore = !input.linkedin
    ? 0
    : clamp(
        (hasSubstantiveText(input.linkedin.headline, 3) ? 20 : 0)
        + (hasSubstantiveText(input.linkedin.about, 12) ? 20 : 0)
        + (input.linkedin.skills.length ? Math.min(35, (input.linkedin.skills.filter((skill) => input.declaredSkills.some((declared) => normalizeSkillName(declared.name) === normalizeSkillName(skill))).length / Math.max(1, input.declaredSkills.length)) * 35) : 0)
        + (input.linkedin.experienceCount > 0 ? 15 : 0)
        + (input.linkedin.educationCount > 0 ? 10 : 0),
      );
  const linkedinIssues: ProfileQualityIssue[] = [];
  if (!input.linkedin) linkedinIssues.push(issue("linkedin-missing", "MEDIUM", "Import LinkedIn evidence", "LinkedIn can verify your public headline, story, and professional history.", "/dashboard/linkedin"));
  else {
    if (!hasSubstantiveText(input.linkedin.headline, 3) || !hasSubstantiveText(input.linkedin.about, 12)) linkedinIssues.push(issue("linkedin-content", "MEDIUM", "Complete LinkedIn headline and About", "A specific LinkedIn story should align with your target role and portfolio evidence.", "/dashboard/linkedin"));
    if (linkedinOnlySkills.length > 0) linkedinIssues.push(issue("linkedin-skills", "LOW", "Reconcile LinkedIn skills", `${linkedinOnlySkills.slice(0, 3).join(", ")} appear on LinkedIn but are not declared in CareerForge.`, "/dashboard/linkedin"));
    if (input.linkedin.experienceCount === 0 && input.linkedin.educationCount === 0) linkedinIssues.push(issue("linkedin-history", "LOW", "Add LinkedIn history", "Experience or education entries make the imported profile more useful for consistency checks.", "/dashboard/linkedin"));
  }

  const categories: ProfileQualityCategory[] = [
    {
      key: "completeness", label: "Profile completeness", score: completenessScore,
      status: statusFor(completenessScore, !input.targetRole && input.declaredSkills.length === 0),
      summary: categorySummary(statusFor(completenessScore), "Several core profile areas still need evidence."),
      metrics: [
        { label: "Core fields", value: `${completenessChecks.filter((item) => item.done).length}/${completenessChecks.length}` },
        { label: "Declared skills", value: String(input.declaredSkills.length) },
        { label: "Portfolio projects", value: String(portfolioProjects.length) },
      ],
      strengths: completenessScore >= 70 ? ["Your core profile has broad evidence coverage."] : [],
      issues: completenessIssues,
    },
    {
      key: "presentation", label: "Professional presentation", score: presentationScore,
      status: statusFor(presentationScore, !headline && !summary),
      summary: categorySummary(statusFor(presentationScore), "Your public professional story can be more specific."),
      metrics: [
        { label: "Headline", value: hasSubstantiveText(headline, 3) ? "Present" : "Missing or thin" },
        { label: "Summary", value: `${wordCount(summary)} words` },
        { label: "LinkedIn story", value: input.linkedin ? (hasSubstantiveText(input.linkedin.headline, 3) && hasSubstantiveText(input.linkedin.about, 12) ? "Present" : "Incomplete") : "Not imported" },
      ],
      strengths: presentationScore >= 75 ? ["Your headline and summary are reasonably specific."] : [],
      issues: presentationIssues,
    },
    {
      key: "skills", label: "Technical skill coverage", score: skillsScore,
      status: requiredSkills.length ? statusFor(skillsScore) : input.declaredSkills.length ? "NEEDS_IMPROVEMENT" : "MISSING_DATA",
      summary: requiredSkills.length
        ? `${assessedRequired} of ${requiredSkills.length} required skills have assessment evidence; ${supportedRequired} have some supporting evidence.`
        : "No verified role requirements are available for this analysis.",
      metrics: [
        { label: "Required skills", value: String(requiredSkills.length) },
        { label: "Assessed", value: String(assessedRequired) },
        { label: "Declared coverage", value: requiredSkills.length ? `${declaredRequired}/${requiredSkills.length}` : "No role selected" },
        { label: "Unverified declarations", value: String(unverifiedDeclared.length) },
      ],
      strengths: assessedRequired > 0 ? [`${assessedRequired} required skill${assessedRequired === 1 ? "" : "s"} have assessment evidence.`] : [],
      issues: skillsIssues,
    },
    {
      key: "projects", label: "Project evidence", score: projectEvidenceScore,
      status: statusFor(projectEvidenceScore, portfolioProjects.length === 0 && input.completedProjects.length === 0 && !input.github),
      summary: portfolioProjects.length || input.completedProjects.length
        ? `${portfolioProjects.length} portfolio project${portfolioProjects.length === 1 ? "" : "s"} and ${input.completedProjects.length} completed recommendation${input.completedProjects.length === 1 ? "" : "s"} are available as evidence.`
        : "Project evidence is missing or only available through connected repositories.",
      metrics: [
        { label: "Portfolio projects", value: String(portfolioProjects.length) },
        { label: "Completed evidence", value: String(completedEvidenceCount) },
        { label: "GitHub repositories", value: input.github ? String(input.github.publicRepositoryCount) : "Not connected" },
        { label: "Average project detail", value: portfolioProjects.length ? `${Math.round(averageProjectScore)}%` : "No projects" },
      ],
      strengths: portfolioProjects.length > 0 ? ["You have portfolio projects that can be strengthened with clearer evidence."] : [],
      issues: projectIssues,
    },
    {
      key: "careerAlignment", label: "Career-role alignment", score: roleAlignmentScore,
      status: !input.targetRole ? "MISSING_DATA" : statusFor(roleAlignmentScore),
      summary: input.targetRole
        ? `${input.targetRole} is your current target. ${missingRoleEvidence.length} required skill${missingRoleEvidence.length === 1 ? "" : "s"} still ${missingRoleEvidence.length === 1 ? "has" : "have"} no visible evidence.`
        : "Select a target role to generate role-specific alignment guidance.",
      metrics: [
        { label: "Target role", value: input.targetRole ?? "Not selected" },
        { label: input.careerAnalysis && careerHeadlineScore(input.careerAnalysis).basis === "evidence" ? "Career evidence match" : "Career match", value: input.careerAnalysis ? `${careerHeadlineScore(input.careerAnalysis).score}%` : "No analysis" },
        { label: "Missing evidence", value: String(missingRoleEvidence.length) },
      ],
      strengths: input.careerAnalysis && careerHeadlineScore(input.careerAnalysis).score >= 70
        ? [careerHeadlineScore(input.careerAnalysis).basis === "evidence"
            ? "Your latest career analysis shows strong evidence-backed role alignment."
            : "Your latest career analysis shows strong declared-skill overlap."]
        : [],
      issues: careerIssues,
    },
    {
      key: "resumeConsistency", label: "Resume consistency", score: resumeScore,
      status: statusFor(resumeScore, !input.resume),
      summary: input.resume?.analyzed
        ? `Latest resume ATS score is ${input.resume.atsScore ?? "not available"}%, with ${resumeSkills.length} detected skills.`
        : "Resume evidence is missing or has not been analyzed.",
      metrics: [
        { label: "Resume", value: input.resume ? input.resume.fileName : "Not uploaded" },
        { label: "ATS score", value: input.resume?.atsScore != null ? `${input.resume.atsScore}%` : "Not analyzed" },
        { label: "Detected skills", value: String(resumeSkills.length) },
        { label: "Resume-only skills", value: String(resumeOnlySkills.length) },
      ],
      strengths: input.resume?.analyzed && (input.resume.atsScore ?? 0) >= 75 ? ["Your latest resume has a strong ATS baseline."] : [],
      issues: resumeIssues,
    },
    {
      key: "linkedinConsistency", label: "LinkedIn consistency", score: linkedinScore,
      status: statusFor(linkedinScore, !input.linkedin),
      summary: input.linkedin
        ? `${input.linkedin.skills.length} LinkedIn skills and ${input.linkedin.experienceCount} experience entr${input.linkedin.experienceCount === 1 ? "y" : "ies"} are available for comparison.`
        : "No LinkedIn profile has been imported.",
      metrics: [
        { label: "Headline", value: hasSubstantiveText(input.linkedin?.headline, 3) ? "Present" : "Missing or thin" },
        { label: "About", value: hasSubstantiveText(input.linkedin?.about, 12) ? "Present" : "Missing or thin" },
        { label: "LinkedIn skills", value: String(input.linkedin?.skills.length ?? 0) },
        { label: "LinkedIn-only skills", value: String(linkedinOnlySkills.length) },
      ],
      strengths: input.linkedin && linkedinScore >= 70 ? ["LinkedIn evidence is reasonably aligned with your profile."] : [],
      issues: linkedinIssues,
    },
  ];

  const strengths = categories.flatMap((category) => category.strengths);
  const missingEvidence = [
    ...(!input.targetRole ? ["Target role"] : []),
    ...(input.declaredSkills.length === 0 ? ["Declared skills"] : []),
    ...(portfolioProjects.length === 0 && input.completedProjects.length === 0 ? ["Project evidence"] : []),
    ...(!input.resume ? ["Resume"] : []),
    ...(!input.linkedin ? ["LinkedIn profile"] : []),
    ...(!input.github ? ["GitHub evidence"] : []),
    ...(missingRoleEvidence.length ? [`Evidence for ${missingRoleEvidence.slice(0, 3).map((skill) => skill.name).join(", ")}`] : []),
  ];
  const recommendations = [...new Map(categories.flatMap((category) => category.issues).map((item) => [item.id, item])).values()]
    .sort((a, b) => ({ HIGH: 0, MEDIUM: 1, LOW: 2 }[a.severity] - { HIGH: 0, MEDIUM: 1, LOW: 2 }[b.severity]))
    .slice(0, 12);
  const score = clamp(categories.reduce((sum, category) => sum + category.score, 0) / categories.length);

  return {
    score,
    computedAt: new Date().toISOString(),
    targetRole: input.targetRole,
    targetCareerId: input.targetCareerId,
    categories,
    strengths: [...new Set(strengths)].slice(0, 8),
    missingEvidence: [...new Set(missingEvidence)].slice(0, 10),
    recommendations,
    skills: skillRows,
    editable: {
      headline: clean(input.portfolio?.headline),
      summary: clean(input.portfolio?.summary),
      skills: input.declaredSkills,
      showcasedSkillIds: input.portfolio?.showcasedSkillIds ?? [],
      projects: portfolioProjects,
    },
    sources: {
      profile: Boolean(input.targetRole || input.declaredSkills.length || profileText),
      resume: Boolean(input.resume),
      github: Boolean(input.github),
      linkedin: Boolean(input.linkedin),
      portfolio: portfolioAvailable,
      assessedSkills: input.declaredSkills.some((skill) => skill.assessed) || input.skillCoverage !== null,
    },
    schema: {
      portfolioAvailable,
      portfolioFieldsAvailable: input.portfolioCapabilities?.fields ?? portfolioAvailable,
      portfolioProjectsAvailable: input.portfolioCapabilities?.projects ?? portfolioAvailable,
      portfolioSkillsAvailable: input.portfolioCapabilities?.skills ?? portfolioAvailable,
    },
  };
}
