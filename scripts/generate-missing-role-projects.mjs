#!/usr/bin/env node
/**
 * Add one curated project for each uncovered role/difficulty cell in the local
 * canonical role catalog. This script is local-only and never imports Prisma.
 * It previews changes by default; pass --write to update projects.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const roles = JSON.parse(readFileSync(join(root, "prisma/data/roles/roles.json"), "utf8"));
const skills = JSON.parse(readFileSync(join(root, "prisma/data/skills/skills.json"), "utf8"));
const projectsPath = join(root, "prisma/data/projects/projects.json");
const projectsText = readFileSync(projectsPath, "utf8");
const projects = JSON.parse(projectsText);
const generatedSource = "CareerForge role-difficulty coverage expansion";
const baseProjects = projects.filter((project) => project.source !== generatedSource);
const difficulties = ["BEGINNER", "INTERMEDIATE", "ADVANCED"];

const recipes = {
  SOFTWARE_ENGINEERING: {
    BEGINNER: ["Accessible Task Workflow", "a small task workflow with a clear interface, input validation, and keyboard-friendly navigation"],
    INTERMEDIATE: ["Integrated Service Workflow", "a multi-step workflow that connects a client, a documented service contract, and persistent sample data"],
    ADVANCED: ["Resilient Service Platform", "a service that handles concurrent requests, dependency failures, and observable recovery behavior"],
  },
  DATA_ANALYTICS: {
    BEGINNER: ["Operations Metrics Workbook", "a compact operations dataset into a documented set of metrics and a readable visual report"],
    INTERMEDIATE: ["Decision Support Dashboard", "related datasets into a tested dashboard with documented metric definitions and useful filters"],
    ADVANCED: ["Experiment Decision Review", "experiment results into a reproducible analysis with uncertainty, guardrail metrics, and a clear decision memo"],
  },
  DATA_SCIENCE: {
    BEGINNER: ["Exploratory Prediction Study", "a clean sample dataset into an exploratory notebook with a simple, explainable baseline"],
    INTERMEDIATE: ["Model Evaluation Pipeline", "a repeatable model evaluation workflow with leakage checks, baseline comparisons, and error analysis"],
    ADVANCED: ["Reproducible Model Monitoring Study", "a versioned model workflow with drift checks, calibration analysis, and reproducible evaluation results"],
  },
  DATA_ENGINEERING: {
    BEGINNER: ["Validated Data Import Pipeline", "a small source file into validated, normalized records with a useful error report"],
    INTERMEDIATE: ["Incremental Warehouse Build", "multiple source extracts into an incremental warehouse model with quality checks and lineage notes"],
    ADVANCED: ["Recoverable Data Platform", "an idempotent data platform with late-arriving records, recovery checkpoints, and measured freshness"],
  },
  AI_ML: {
    BEGINNER: ["Model-Assisted Classification Demo", "a labeled sample dataset into a baseline model or AI-assisted classification demo with inspectable results"],
    INTERMEDIATE: ["Evaluated Inference Service", "a model-backed service with a documented request contract, evaluation set, and fallback behavior"],
    ADVANCED: ["Reliable Model Serving System", "a versioned model-serving workflow with safety checks, latency evaluation, and rollback evidence"],
  },
  CYBERSECURITY: {
    BEGINNER: ["Secure Configuration Review", "a contained lab configuration into a prioritized findings report with reproducible checks"],
    INTERMEDIATE: ["Vulnerability Triage Lab", "a bounded set of test findings into a risk-ranked remediation plan with verification evidence"],
    ADVANCED: ["Threat Detection Exercise", "a simulated incident into a detection, triage, containment, and recovery workflow with an audit trail"],
  },
  CLOUD_DEVOPS: {
    BEGINNER: ["Containerized Service Deployment", "a small service into a reproducible container build with health checks and a documented deployment"],
    INTERMEDIATE: ["Observable Release Pipeline", "a tested build into a staged release workflow with deployment checks, metrics, and rollback instructions"],
    ADVANCED: ["Resilient Multi-Environment Platform", "a multi-environment platform with least-privilege configuration, failure drills, and recovery measurements"],
  },
  TESTING_QA: {
    BEGINNER: ["Risk-Based Smoke Suite", "a sample application into a concise risk-based test plan and an automated smoke suite"],
    INTERMEDIATE: ["Cross-Layer Regression Suite", "a core user journey into maintainable API and UI regression coverage with stable test data"],
    ADVANCED: ["Continuous Quality Gate", "a release quality gate that tracks flaky tests, coverage gaps, and failure triage evidence"],
  },
  NETWORKING: {
    BEGINNER: ["Network Health Monitor", "a small lab network into an inventory and reachability report with clear alert thresholds"],
    INTERMEDIATE: ["Segmented Network Lab", "a segmented lab topology with documented access rules and repeatable connectivity checks"],
    ADVANCED: ["Network Resilience Drill", "a simulated network failure into a measured failover and recovery exercise with a runbook"],
  },
  DATABASES: {
    BEGINNER: ["Data Model and Query Lab", "a small relational dataset into a documented schema with tested queries and integrity checks"],
    INTERMEDIATE: ["Transactional Data Service", "a data service with migrations, transaction boundaries, and concurrency-focused integration cases"],
    ADVANCED: ["Recoverable Database Workload", "a measured database workload with query plans, backup verification steps, and a tested recovery procedure"],
  },
  PROFESSIONAL: {
    BEGINNER: ["Technical Onboarding Guide", "a small technical workflow into a clear onboarding guide with verified examples and a glossary"],
    INTERMEDIATE: ["API Standards Package", "a service interface into reusable API documentation, examples, and an operational runbook"],
    ADVANCED: ["Architecture Decision Dossier", "a system change into an evidence-based architecture proposal, risk register, and rollout plan"],
  },
  EMERGING_TECHNOLOGIES: {
    BEGINNER: ["Interactive Technology Prototype", "a contained emerging-technology concept into a small interactive prototype with explicit limitations"],
    INTERMEDIATE: ["Simulated Asset Workflow", "a simulated asset workflow with role checks, test fixtures, and clear failure handling"],
    ADVANCED: ["Evaluated Distributed Prototype", "a threat-modeled prototype with deterministic tests, performance measurements, and an upgrade plan"],
  },
};

const categoryOverrides = {
  "frontend-developer": "FRONTEND",
  "fullstack-developer": "FULLSTACK",
  "mobile-developer": "MOBILE",
  "android-developer": "MOBILE",
  "ios-developer": "MOBILE",
  "flutter-developer": "MOBILE",
  "react-native-developer": "MOBILE",
  "embedded-developer": "EMBEDDED",
  "embedded-systems-engineer": "EMBEDDED",
  "iot-engineer": "EMBEDDED",
  "iot-developer": "EMBEDDED",
  "software-architect": "SYSTEM_DESIGN",
  "system-architect": "SYSTEM_DESIGN",
  "devops-engineer": "DEVOPS",
  "platform-engineer": "DEVOPS",
  "sre": "DEVOPS",
  "blockchain-developer": "EMERGING",
  "ar-vr-developer": "EMERGING",
};
const categoryByFamily = {
  SOFTWARE_ENGINEERING: "BACKEND",
  DATA_ANALYTICS: "ANALYTICS",
  DATA_SCIENCE: "DATA_SCIENCE",
  DATA_ENGINEERING: "DATA_ENGINEERING",
  AI_ML: "AI_ML",
  CYBERSECURITY: "CYBERSECURITY",
  CLOUD_DEVOPS: "CLOUD",
  TESTING_QA: "TESTING",
  NETWORKING: "NETWORKING",
  DATABASES: "DATA_ENGINEERING",
  PROFESSIONAL: "SYSTEM_DESIGN",
  EMERGING_TECHNOLOGIES: "EMERGING",
};
const roleRecipes = {
  "frontend-developer": {
    ADVANCED: ["Accessible Offline-Ready Client", "a responsive client experience with keyboard navigation, resilient loading states, and measured rendering performance"],
  },
  "mobile-developer": {
    BEGINNER: ["Pocket Habit Tracker", "a small mobile habit tracker with clear empty states, local sample data, and accessible controls"],
    INTERMEDIATE: ["Offline-First Field Notes", "a mobile field-notes workflow that works offline and reconciles edits when connectivity returns"],
  },
  "android-developer": {
    ADVANCED: ["Reliable Android Sync Client", "an Android client that synchronizes queued edits safely and reports lifecycle and network failures"],
  },
  "ios-developer": {
    ADVANCED: ["Resilient iOS Capture Client", "an iOS capture workflow with accessible interaction, privacy-conscious local storage, and measured startup performance"],
  },
  "flutter-developer": {
    ADVANCED: ["Cross-Platform Offline Workspace", "a cross-platform workspace with consistent navigation, offline edits, and tested platform-specific behavior"],
  },
  "react-native-developer": {
    ADVANCED: ["Cross-Platform Sync Dashboard", "a cross-platform dashboard with queued updates, network recovery, and verified platform behavior"],
  },
  "embedded-developer": {
    BEGINNER: ["Sensor Data Logger", "a simulated sensor read loop that timestamps samples, rejects invalid values, and produces a compact log"],
    INTERMEDIATE: ["Edge Telemetry Gateway", "a device gateway that batches telemetry, handles reconnects, and validates a versioned message format"],
  },
  "embedded-systems-engineer": {
    BEGINNER: ["Microcontroller State Machine", "a simulated controller state machine with bounded inputs, clear transitions, and repeatable tests"],
    INTERMEDIATE: ["Real-Time Sensor Controller", "a real-time sensor controller with scheduling constraints, fault injection, and timing measurements"],
  },
  "iot-engineer": {
    BEGINNER: ["Connected Sensor Monitor", "a simulated connected sensor that validates readings and displays device status"],
    INTERMEDIATE: ["Device Fleet Telemetry Gateway", "a small device fleet that publishes versioned telemetry and recovers from intermittent connections"],
  },
  "iot-developer": {
    BEGINNER: ["Connected Device Status Panel", "a simulated device that reports readings and connectivity state to a simple status panel"],
    INTERMEDIATE: ["Edge-to-Cloud Telemetry Flow", "an edge-to-cloud telemetry flow with batching, schema validation, and replayable test events"],
  },
  "system-architect": {
    BEGINNER: ["Service Boundary Map", "a small system design with documented service boundaries, data ownership, and one worked request flow"],
    INTERMEDIATE: ["Incremental Architecture Evolution", "a migration plan that extracts one bounded capability while preserving compatibility and rollback paths"],
  },
  "software-architect": {
    BEGINNER: ["Architecture Tradeoff Brief", "a compact application design comparing two implementation options against explicit quality goals"],
    INTERMEDIATE: ["Modular Application Blueprint", "a modular application blueprint with dependency boundaries, an integration seam, and a migration sequence"],
  },
  "ar-vr-developer": {
    BEGINNER: ["Guided Spatial Interaction Demo", "a small spatial interaction demo with clear user guidance, bounded movement, and an accessibility fallback"],
  },
  "blockchain-developer": {
    BEGINNER: ["Local Ledger Explorer", "a local-only ledger explorer that displays deterministic sample transactions and validates their structure"],
  },
};

function validateExistingCatalog() {
  const roleKeys = new Set(roles.map(({ key }) => key));
  const skillKeys = new Set(skills.map(({ key }) => key));
  const projectKeys = new Set();
  const projectTitles = new Set();
  const errors = [];
  for (const role of roles) {
    if (!role.key || !role.title || !Array.isArray(role.skills) || role.skills.length === 0) errors.push(`Invalid role record: ${role.key || "(missing key)"}`);
    for (const requirement of role.skills || []) if (!skillKeys.has(requirement.skill)) errors.push(`${role.key} references unknown skill ${requirement.skill}`);
  }
  for (const project of projects) {
    const titleKey = project.title?.normalize("NFKC").trim().toLocaleLowerCase("en-US");
    if (!project.key || projectKeys.has(project.key)) errors.push(`Duplicate or missing project key: ${project.key || "(missing key)"}`);
    if (!titleKey || projectTitles.has(titleKey)) errors.push(`Duplicate or missing project title: ${project.title || "(missing title)"}`);
    projectKeys.add(project.key);
    projectTitles.add(titleKey);
    if (!difficulties.includes(project.difficulty)) errors.push(`${project.key} has unsupported difficulty ${project.difficulty}`);
    if (!project.description || !project.outcomes?.length || !project.skills?.length || !project.roles?.length) errors.push(`${project.key} is missing project content or links`);
    for (const skill of project.skills || []) if (!skillKeys.has(skill)) errors.push(`${project.key} references unknown skill ${skill}`);
    for (const link of project.roles || []) if (!roleKeys.has(link.key)) errors.push(`${project.key} references unknown role ${link.key}`);
  }
  if (errors.length) throw new Error(`Catalog validation failed:\n${errors.map((error) => `- ${error}`).join("\n")}`);
}

function getCoverage() {
  const coverage = new Map(roles.map(({ key }) => [key, Object.fromEntries(difficulties.map((difficulty) => [difficulty, new Set()]))]));
  for (const project of baseProjects) {
    for (const role of project.roles || []) {
      coverage.get(role.key)?.[project.difficulty]?.add(project.key);
    }
  }
  return coverage;
}

function createProject(role, difficulty) {
  const [concept, scenario] = roleRecipes[role.key]?.[difficulty] ?? recipes[role.family]?.[difficulty] ?? [];
  if (!concept) throw new Error(`No project recipe for ${role.family} / ${difficulty} (${role.key})`);
  const required = role.skills.map(({ skill }) => skill);
  const selectedSkills = [...new Set(required)].slice(0, difficulty === "BEGINNER" ? 3 : difficulty === "INTERMEDIATE" ? 5 : 6);
  const skillNames = new Map(skills.map(({ key, name }) => [key, name]));
  const namedSkills = selectedSkills.map((key) => skillNames.get(key)).filter(Boolean);
  const skillSummary = namedSkills.join(", ");
  const level = difficulty.toLocaleLowerCase("en-US");
  const scope = difficulty === "BEGINNER"
    ? "Use a small local fixture, implement one end-to-end flow, validate inputs, and explain the design in a short README."
    : difficulty === "INTERMEDIATE"
      ? "Separate the main workflow into testable components, cover integration and failure paths, and document one meaningful design tradeoff."
      : "Include a threat or failure model, measurable quality or performance checks, recovery behavior, and a reproducible demo with an operations note.";
  const outcomes = [
    `A working ${concept.toLocaleLowerCase("en-US")} that demonstrates ${skillSummary}.`,
    "A documented input/output contract with validation and useful handling for invalid or incomplete data.",
    "Automated tests for a normal case, a boundary case, and a failure case.",
    "A README with setup steps, a diagram or workflow sketch, sample output, and known limitations.",
  ];
  if (difficulty === "ADVANCED") outcomes.push("A short evaluation report with measured quality or performance results and a recovery runbook.");

  const article = difficulty === "ADVANCED" ? "an" : "a";
  return {
    key: `role-project-${role.key}-${level}`,
    title: `${role.title}: ${difficulty[0]}${difficulty.slice(1).toLocaleLowerCase("en-US")} ${concept}`,
    description: `Build ${article} ${level}-level ${role.title} portfolio project that turns ${scenario}. Use ${skillSummary} as the core skill set. ${scope}`,
    category: categoryOverrides[role.key] ?? categoryByFamily[role.family] ?? "EMERGING",
    difficulty,
    estimatedHours: difficulty === "BEGINNER" ? 8 : difficulty === "INTERMEDIATE" ? 18 : 30,
    roles: [{ key: role.key, isPrimary: true }],
    skills: selectedSkills,
    outcomes,
    prerequisites: difficulty === "BEGINNER" ? [] : required.slice(0, difficulty === "INTERMEDIATE" ? 1 : 2),
    portfolioValue: difficulty === "BEGINNER" ? 3 : difficulty === "INTERMEDIATE" ? 4 : 5,
    verificationStatus: "CURATED_CONCEPT",
    source: "CareerForge role-difficulty coverage expansion",
  };
}

validateExistingCatalog();
const coverage = getCoverage();
const missing = roles.flatMap((role) => difficulties
  .filter((difficulty) => coverage.get(role.key)[difficulty].size === 0)
  .map((difficulty) => createProject(role, difficulty)));
const newKeys = new Set(missing.map(({ key }) => key));
const newTitles = new Set(missing.map(({ title }) => title.normalize("NFKC").trim().toLocaleLowerCase("en-US")));
if (newKeys.size !== missing.length || newTitles.size !== missing.length) throw new Error("Generated projects contain duplicate keys or titles.");
for (const project of missing) {
  if (baseProjects.some((existing) => existing.key === project.key || existing.title.normalize("NFKC").trim().toLocaleLowerCase("en-US") === project.title.normalize("NFKC").trim().toLocaleLowerCase("en-US"))) {
    throw new Error(`Generated project collides with an existing record: ${project.key}`);
  }
}

const updatedProjects = [...baseProjects, ...missing];
const afterCoverage = new Map(roles.map(({ key }) => [key, Object.fromEntries(difficulties.map((difficulty) => [difficulty, new Set()]))]));
for (const project of updatedProjects) for (const role of project.roles) afterCoverage.get(role.key)?.[project.difficulty]?.add(project.key);
const remaining = roles.flatMap((role) => difficulties.filter((difficulty) => !afterCoverage.get(role.key)[difficulty].size).map((difficulty) => `${role.key}:${difficulty}`));
if (remaining.length) throw new Error(`Generation left uncovered role/difficulty cells: ${remaining.join(", ")}`);

const addedByDifficulty = Object.fromEntries(difficulties.map((difficulty) => [difficulty, missing.filter((project) => project.difficulty === difficulty).length]));
console.log(JSON.stringify({
  mode: process.argv.includes("--write") ? "write" : "preview",
  roles: roles.length,
  existingProjects: baseProjects.length,
  existingGeneratedProjectsRebuilt: projects.length - baseProjects.length,
  existingRoleProjectLinks: baseProjects.reduce((sum, project) => sum + project.roles.length, 0),
  newProjects: missing.length,
  newProjectsByDifficulty: addedByDifficulty,
  finalProjects: updatedProjects.length,
  finalRoleProjectLinks: updatedProjects.reduce((sum, project) => sum + project.roles.length, 0),
  uncoveredRoleDifficultyCellsAfterGeneration: remaining.length,
}, null, 2));

if (process.argv.includes("--write")) {
  const eol = projectsText.includes("\r\n") ? "\r\n" : "\n";
  writeFileSync(projectsPath, JSON.stringify(updatedProjects, null, 1).replace(/\n/g, eol) + eol, "utf8");
  console.log("Updated prisma/data/projects/projects.json; no database was accessed.");
}
