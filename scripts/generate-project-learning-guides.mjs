#!/usr/bin/env node
/** Generate the versioned, local learning-guide catalog from canonical project data. */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const projects = read("prisma/data/projects/projects.json");
const skills = new Map(read("prisma/data/skills/skills.json").map((s) => [s.key, s]));
const roles = new Map(read("prisma/data/roles/roles.json").map((r) => [r.key, r]));
const titleCase = (s) => s.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const wordCount = (s) => s.trim().split(/\s+/).length;
const coreEvidence = {
  FRONTEND: ["Responsive interaction and accessible interface behavior", "Keyboard, viewport and validation checks"],
  BACKEND: ["API contract correctness, data integrity and safe error behavior", "Contract, validation and failure-path tests"],
  FULLSTACK: ["End-to-end feature behavior across client, API and persistence", "A reproducible user-flow test and integration evidence"],
  MOBILE: ["Device-appropriate interaction, lifecycle and offline/error behavior", "Tests or recorded checks across supported device states"],
  ANALYTICS: ["Data quality, defensible calculations and decision-relevant visualization", "Reproducible query/analysis and checked sample outputs"],
  DATA_SCIENCE: ["Baseline comparison, leakage control and metric selection", "Reproducible evaluation split, metrics and error analysis"],
  AI_ML: ["Model behavior, evaluation quality and limits communicated", "Baseline metrics, representative error cases and reproducible runs"],
  DATA_ENGINEERING: ["Pipeline correctness, schema handling and recoverable failures", "Validation checks, rerun evidence and documented data contracts"],
  DEVOPS: ["Repeatable build/release workflow and service observability", "Deployment checks, logs/metrics and recovery walkthrough"],
  CLOUD: ["Secure, cost-aware cloud design and operational readiness", "Configuration review, health checks and a failure/recovery test"],
  CYBERSECURITY: ["Threat coverage, safe controls and reproducible findings", "Threat model, controlled test evidence and remediation verification"],
  NETWORKING: ["Protocol/configuration correctness and diagnostic quality", "Topology/configuration artifacts and connectivity test evidence"],
  EMBEDDED: ["Hardware/software integration, timing and safe failure behavior", "Repeatable bench/simulation checks and interface documentation"],
  TESTING: ["Risk-based coverage, clear defect reproduction and useful assertions", "Test matrix, repeatable runs and traceable defect evidence"],
  SYSTEM_DESIGN: ["Coherent components, data flow, capacity assumptions and failure strategy", "Architecture diagram with justified constraints and failure walkthrough"],
  EMERGING: ["Domain-specific prototype behavior and limits of the simulation or proof", "Reproducible experiment, measured result and explicit assumptions"],
};

function build(p) {
  const primary = p.roles.find((r) => r.isPrimary)?.key ?? p.roles[0]?.key;
  const role = roles.get(primary);
  const roleName = role?.title ?? "the selected career role";
  const skillNames = p.skills.map((key) => skills.get(key)?.name ?? titleCase(key)).slice(0, 2);
  const skillSentence = skillNames.slice(0, 5).join(", ");
  const outputs = p.outcomes?.length ? p.outcomes.slice(0, 1) : ["A working, documented project outcome"];
  const [coreCriterion, coreProof] = coreEvidence[p.category] ?? coreEvidence.EMERGING;
  const categoryExtension = {
    FRONTEND: "Add accessibility automation and measure load behavior on a constrained device.",
    BACKEND: "Add idempotency, request tracing and a documented API versioning strategy.",
    FULLSTACK: "Add end-to-end contract tests and evaluate one alternative client/server boundary.",
    MOBILE: "Add offline recovery and test a second screen size or device lifecycle state.",
    ANALYTICS: "Add a data dictionary, freshness checks and a reproducible stakeholder summary.",
    DATA_SCIENCE: "Compare a second baseline and document subgroup/error analysis without overstating causality.",
    AI_ML: "Compare a baseline model and evaluate representative failure cases and safety limits.",
    DATA_ENGINEERING: "Add schema evolution, retry behavior and a data-quality report for an invalid batch.",
    DEVOPS: "Add rollback automation, actionable alerts and a recovery-time measurement.",
    CLOUD: "Compare a lower-cost deployment option and document its availability trade-offs.",
    CYBERSECURITY: "Add a second controlled threat scenario and verify the remediation with repeatable evidence.",
    NETWORKING: "Add a failure-injection exercise and document a packet or route-level diagnosis.",
    EMBEDDED: "Measure timing under load and add a safe recovery path for a sensor or device fault.",
    TESTING: "Add mutation or fault-injection checks to test whether assertions catch meaningful regressions.",
    SYSTEM_DESIGN: "Model a capacity increase and explain how one component failure changes the design.",
    EMERGING: "Compare a second implementation or simulation assumption and publish the limits of the comparison.",
  }[p.category] ?? "Add a measured improvement and document the new constraint it introduces.";
  const projectRubric = [
    ["Problem framing and project-specific acceptance criteria", 15, "Requirements identify the intended user, scope and measurable success checks for this project."],
    [coreCriterion, 25, `${coreProof}. Evidence must come from ${p.title}, not an unrelated demo.`],
    ["Technical design and canonical skill application", 20, `Design choices are explained and at least one mapped skill (${skillNames.join(", ") || "catalog skills"}) is visible in a named artifact.`],
    ["Testing, validation and reliability", 15, "Normal, boundary and failure cases have repeatable evidence; limitations are reported accurately."],
    ["Usability, accessibility or operational fit", 10, "The intended user or operator can complete the demonstrated workflow and relevant quality needs are addressed."],
    ["Documentation, reproducibility and reflection", 15, "A reviewer can reproduce the work, inspect evidence and understand one justified next improvement."],
  ].map(([criterion, points, evidence]) => ({ criterion, points, evidence }));
  const desc = (p.description || p.title).replace(/[.!?]+$/, "").split(/\s+/).slice(0, 8).join(" ");
  const overview = `${p.title} gives a student a bounded way to build and explain a solution to a problem encountered in ${roleName.toLowerCase()} work. ${desc}. The intended users are people who need a dependable result from this workflow, such as a project stakeholder, analyst, operator or end user; the student should name the actual audience and validate its needs before implementation.\n\nThe project matters because a portfolio artifact should show decisions and evidence, not just a screenshot or a list of tools. Students will turn the stated need into observable requirements, choose a design suited to ${p.category.toLowerCase().replace(/_/g, " ")} work, implement the core flow, and test expected and failure cases. The finished solution should make its inputs, outputs, constraints and known limitations clear.\n\nThe catalog maps this work to ${skillSentence || "the role's canonical skills"}. Students should demonstrate each mapped skill in a specific artifact or project phase and explain why it was used. Expected outcomes include ${outputs.slice(0, 3).join(", ")}. A successful submission is reproducible from its README, includes evidence that acceptance criteria pass, and gives an interviewer enough context to discuss design choices, quality trade-offs and a reasonable next improvement. The scope is intentionally limited to a student portfolio; production deployment, sensitive real-user data and claims of business impact require separate authorization and evidence.`;
  const problemStatement = {
    context: `${roleName} teams need a clear, testable way to address the workflow represented by ${p.title}.`,
    problem: `Build a solution that accepts realistic inputs for this use case and produces the outcomes promised by the project brief.`,
    limitations: "A prototype can fail through ambiguous requirements, invalid inputs, missing edge cases, inaccessible interaction or results that cannot be reproduced.",
    proposedSolution: `Implement ${p.title} as a small, documented system with explicit acceptance criteria, validation and a repeatable demonstration.`,
    benefits: "The project should reduce manual ambiguity, make the relevant information or action easier to use, and provide observable evidence of correctness. Quantify benefits only with measured results.",
  };
  const objectives = [
    `Translate the ${p.title} brief into at least five testable functional and quality requirements.`,
    `Design and document the data, component or workflow boundaries required by the selected solution.`,
    `Implement the primary user or operator flow and demonstrate each stated outcome.`,
    `Apply ${skillNames[0] ?? "the primary mapped skill"} in a named artifact and explain the implementation choice.`,
    "Validate normal, boundary and invalid-input cases with repeatable tests or recorded checks.",
    "Publish a reproducible README with setup, usage, limitations and evidence of completion.",
  ];
  const prereqKeys = [...new Set(p.prerequisites ?? [])];
  const mandatory = prereqKeys.slice(0, Math.min(3, prereqKeys.length)).map((key) => ({ skillId: key, skillName: skills.get(key)?.name ?? titleCase(key) }));
  const recommended = skillNames.filter((n) => !mandatory.some((m) => m.skillName === n)).slice(0, 3).map((skillName) => ({ skillId: p.skills.find((key) => skills.get(key)?.name === skillName), skillName }));
  const phases = [
    ["Discover and bound the problem", `Identify the intended user, workflow, constraints and the minimum useful scope for ${p.title}.`, "A one-page brief with user, assumptions, exclusions and success measures.", "A reviewer can decide whether each requirement is in scope and how it will be checked."],
    ["Specify requirements and examples", "Write user stories or use cases, acceptance criteria, representative inputs and failure cases.", "A prioritized requirement list and example scenarios.", "Every core outcome maps to at least one observable acceptance check."],
    ["Design the solution", `Sketch the ${p.category.toLowerCase().replace(/_/g, " ")} architecture, interfaces, data flow and validation points; select only tools that support the requirements.`, "Architecture or workflow diagram, data model where relevant, and a justified stack decision.", "A peer can trace an input through the system to its expected output."],
    ["Build a thin end-to-end slice", "Implement the smallest complete path from input to useful output before expanding secondary features.", "A runnable vertical slice and setup instructions.", "The main path works from a clean checkout using documented commands."],
    ["Complete and harden core behavior", `Implement remaining outcomes (${outputs.slice(0, 3).join("; ")}) and handle invalid, missing and boundary data.`, "Feature-complete project with validation and useful error states.", "Each in-scope requirement has a linked implementation and a demonstrated result."],
    ["Test, review and improve", "Run unit or component checks plus a realistic end-to-end walkthrough; fix defects and record any unresolved limitation.", "Test evidence, defect notes and a short quality review.", "The acceptance checks pass and a second person can reproduce the walkthrough."],
    ["Package the portfolio submission", "Prepare the README, diagrams or report, screenshots or sample output, resume bullets and interview notes.", "A clean repository and presentation-ready evidence bundle.", "A reviewer can set up the project, understand its purpose and verify its claims."],
  ].map(([name, tasks, output, completionCriteria], index) => ({
    order: index + 1,
    name,
    description: `${name} advances ${p.title} by turning the project brief into a reviewable artifact. ${tasks}`,
    tasks,
    skillsPracticed: [],
    output,
    completionCriteria,
  }));
  const skillMappings = p.skills.map((skillId) => ({ skillId, skillName: skills.get(skillId)?.name ?? titleCase(skillId), whyNeeded: `${skills.get(skillId)?.name ?? titleCase(skillId)} supports a named requirement or quality goal in ${p.title}.`, practiceLocation: `Apply it during the ${phases[2].name.toLowerCase()} and ${phases[4].name.toLowerCase()} phases; point to the relevant code, model, analysis or test evidence.` }));
  for (const phase of phases) {
    phase.skillsPracticed = skillMappings
      .filter((mapping) => mapping.practiceLocation.toLocaleLowerCase().includes(phase.name.toLocaleLowerCase()))
      .map((mapping) => mapping.skillName);
  }
  const testingAndValidation = {
    functional: [
      `Verify each stated outcome for ${p.title} using the acceptance checks defined in the requirements phase.`,
      "Exercise valid, empty, boundary and invalid inputs and record the expected result.",
    ],
    technical: [
      coreProof,
      `Review the implementation of ${skillNames.join(" and ") || "the mapped skills"} and make one representative test reproducible from the README.`,
    ],
    security: [
      p.category === "CYBERSECURITY" ? "Use an isolated, authorized test environment and document scope before running security checks." : "Use synthetic or public sample data; do not commit credentials, personal data or private tokens.",
      "Check that errors and logs do not expose secrets or unintended user data.",
    ],
    quality: [
      "Run the documented checks from a clean checkout and record tool versions and results.",
      "Review accessibility or operator usability, failure recovery and known limitations relevant to this project.",
    ],
  };
  const guide = {
    schemaVersion: 1, projectKey: p.key, title: p.title, primaryRoleId: primary, difficulty: p.difficulty,
    overview, problemStatement, learningObjectives: objectives,
    prerequisites: { mandatory, recommended, optional: ["Version control fundamentals", "Basic command-line use"] },
    skillMappings,
    technologyStack: { recommended: [...new Set(skillNames.slice(0, 5))], selectionGuidance: "Choose tools that fit the role, project constraints and student access. Record versions and justify material choices; this catalog does not require every listed skill name to be a software package." },
    implementationPhases: phases,
    testingAndValidation,
    extensionOpportunities: [categoryExtension, "Add one user-requested feature and revise the acceptance criteria before implementing it.", "Measure one quality attribute, compare it with a stated baseline, and report the trade-off."],
    deliverables: ["Runnable source or reproducible analysis artifacts", "Requirements and design notes or diagram", "Automated tests or documented validation evidence", "README with setup, usage, sample output and known limitations", "Short reflection identifying one measured improvement"],
    assessmentRubric: projectRubric,
    placementGuidance: {
      resumeBullets: [`Built ${p.title} for ${roleName.toLowerCase()}, implementing ${skillNames.slice(0, 3).join(", ") || "the mapped role skills"} and documenting measurable acceptance checks.`, `Validated ${p.title} with repeatable tests for core and edge cases; report only measured coverage, performance or user outcomes.`],
      readmeSections: ["Problem and intended users", "Features and acceptance criteria", "Architecture and technology decisions", "Prerequisites and setup", "Usage and sample output", "Testing and validation evidence", "Limitations, privacy considerations and next steps", "Credits and data-source notes"],
      repositoryStructure: ["README.md with reproducible setup and usage", "src/ or notebooks/ for implementation artifacts", "tests/ or validation/ for repeatable checks", "docs/ for diagrams, data dictionary or design notes", ".env.example with placeholders only; never commit credentials"],
      evidenceToDemonstrate: [...outputs, "A repeatable acceptance-test result", "A short design or workflow diagram and a documented limitation"],
      presentationSuggestions: ["Open with the user problem and a short live or recorded walkthrough.", "Show one important design decision and the evidence that it works.", "Close with measured results, limitations and the next improvement."],
      interviewQuestions: ["Which user need did you prioritize, and how did you turn it into acceptance criteria?", "What important design decision did you make, and what alternative did you reject?", "How did you test invalid or boundary cases?", "What limitation remains, and how would you address it with more time?", "Which mapped skill is most visible in the artifact, and what evidence supports that claim?"],
      technicalDiscussionTopics: [
        `Explain how ${coreCriterion.toLowerCase()} shaped the design of ${p.title}.`,
        `Describe the trade-offs in using ${skillNames.join(" and ") || "the selected canonical skills"} for this scope.`,
        `Walk through a failure case and the validation evidence that would catch it.`,
      ],
    },
    qualityNotes: { sourceDescription: p.description, catalogOutcomes: outputs, estimatedHours: p.estimatedHours, category: p.category },
  };
  if (wordCount(overview) < 150 || wordCount(overview) > 250) throw new Error(`${p.key} overview is ${wordCount(overview)} words`);
  return guide;
}

const guides = projects.map(build);
const output = join(root, "prisma/data/projects/project-learning-guides.v1.json");
writeFileSync(output, `${JSON.stringify({ schemaVersion: 1, generatedFrom: "projects.json + roles.json + skills.json", guides }, null, 2)}\n`);
const md = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
const catalogDoc = ["# CareerForge AI Project Learning Catalog", "", "Versioned catalog: `prisma/data/projects/project-learning-guides.v1.json`. This document is generated from the same source.", "", `**Scope:** ${guides.length} project guides; project keys and existing role links are retained.`, "", "Guide fields include overview, problem statement, measurable objectives, skill mappings, stack guidance, implementation phases, testing, extensions, a 100-point rubric, repository structure and placement preparation.", "", "## Project guides", ""];
for (const g of guides) {
  catalogDoc.push(`### ${g.title}`, "", `- **Key:** \`${g.projectKey}\` | **Role:** ${roles.get(g.primaryRoleId)?.title ?? g.primaryRoleId} | **Difficulty:** ${g.difficulty} | **Estimate:** ${g.qualityNotes.estimatedHours} hours`, "", g.overview, "", "#### Problem statement", "", ...Object.entries(g.problemStatement).map(([k, v]) => `- **${titleCase(k)}:** ${md(v)}`), "", "#### Learning objectives", "", ...g.learningObjectives.map((x, i) => `${i + 1}. ${md(x)}`), "", "#### Prerequisites", "", `- **Mandatory:** ${g.prerequisites.mandatory.map((x) => x.skillName).join(", ") || "None beyond the stated project brief"}`, `- **Recommended:** ${g.prerequisites.recommended.map((x) => x.skillName).join(", ") || "None"}`, `- **Optional:** ${g.prerequisites.optional.join(", ")}`, "", "#### Canonical skill practice", "", "| Skill ID | Skill | Why needed | Where practiced |", "|---|---|---|---|", ...g.skillMappings.map((x) => `| \`${x.skillId}\` | ${md(x.skillName)} | ${md(x.whyNeeded)} | ${md(x.practiceLocation)} |`), "", `#### Technology stack\n\n${g.technologyStack.recommended.join(", ")}\n\n${g.technologyStack.selectionGuidance}`, "", "#### Implementation roadmap", "", ...g.implementationPhases.map((p) => `**${p.order}. ${p.name}**\n\n${p.description}\n\n- Tasks: ${p.tasks}\n- Skills practiced: ${p.skillsPracticed.join(", ") || "See mapped skills in design and hardening phases."}\n- Output: ${p.output}\n- Completion: ${p.completionCriteria}`), "", "#### Testing and validation", "", ...Object.entries(g.testingAndValidation).flatMap(([name, items]) => [`**${titleCase(name)}**`, ...items.map((item) => `- ${item}`), ""]), "#### Extension opportunities", "", ...g.extensionOpportunities.map((item) => `- ${item}`), "", "#### Deliverables", "", ...g.deliverables.map((x) => `- ${x}`), "", "#### Assessment rubric (100 points)", "", "| Criterion | Points | Evidence |", "|---|---:|---|", ...g.assessmentRubric.map((x) => `| ${md(x.criterion)} | ${x.points} | ${md(x.evidence)} |`), "", "#### Placement preparation", "", "**Resume guidance**", ...g.placementGuidance.resumeBullets.map((x) => `- ${x}`), "", "**README sections**", ...g.placementGuidance.readmeSections.map((x) => `- ${x}`), "", "**Repository structure**", ...g.placementGuidance.repositoryStructure.map((x) => `- ${x}`), "", "**Evidence to demonstrate**", ...g.placementGuidance.evidenceToDemonstrate.map((x) => `- ${x}`), "", "**Presentation suggestions**", ...g.placementGuidance.presentationSuggestions.map((x) => `- ${x}`), "", "**Interview questions**", ...g.placementGuidance.interviewQuestions.map((x, i) => `${i + 1}. ${x}`), "", "**Technical discussion topics**", ...g.placementGuidance.technicalDiscussionTopics.map((x) => `- ${x}`), "", "---", "");
}
writeFileSync(join(root, "docs/CAREERFORGE_COMPLETE_PROJECT_CATALOG.md"), `${catalogDoc.join("\n").trimEnd()}\n`);
console.log(`Generated ${guides.length} learning guides at ${output}`);
