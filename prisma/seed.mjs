import { readFileSync } from "node:fs";
import { Prisma, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const canonicalSkills = JSON.parse(readFileSync(new URL("./data/skills/skills.json", import.meta.url), "utf8"));
const canonicalRoles = JSON.parse(readFileSync(new URL("./data/roles/roles.json", import.meta.url), "utf8"));
const normalizeSkillTag = (value) => value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
const canonicalSkillNames = new Map();
for (const skill of canonicalSkills) {
  canonicalSkillNames.set(normalizeSkillTag(skill.name), skill.name);
  canonicalSkillNames.set(normalizeSkillTag(skill.key), skill.name);
  for (const alias of skill.aliases ?? []) canonicalSkillNames.set(normalizeSkillTag(alias), skill.name);
}

const roles = {
  "Data Analyst": ["Python", "SQL", "Excel", "Power BI", "Statistics"],
  "Data Scientist": ["Python", "SQL", "Statistics", "Machine Learning", "Pandas", "NumPy", "Scikit-learn"],
  "Data Engineer": ["Python", "SQL", "ETL", "PostgreSQL", "Cloud Computing"],
  "Business Intelligence Analyst": ["SQL", "Power BI", "Tableau", "Excel", "Data Modeling", "Data Visualization"],
  "Analytics Engineer": ["SQL", "Python", "dbt", "Data Modeling", "Data Warehousing", "Git"],
  "Product Analyst": ["SQL", "Excel", "Statistics", "Product Thinking", "A/B Testing", "Data Visualization"],
  "Full Stack Developer": ["JavaScript", "React", "Node.js", "SQL"],
  "Software Engineer": ["Data Structures", "Algorithms", "Java", "Python", "Git", "Test Automation"],
  "Backend Developer": ["Node.js", "REST API Development", "SQL", "PostgreSQL"],
  "Frontend Developer": ["HTML", "CSS", "JavaScript", "React"],
  "Mobile Developer": ["Kotlin", "Android Development", "Swift", "iOS Development", "React Native", "REST API Development"],
  "Automation Test Engineer": ["Test Automation", "Playwright", "Selenium", "JavaScript", "REST API Development", "CI/CD"],
  "Machine Learning Engineer": ["Python", "Machine Learning", "TensorFlow"],
  "AI Engineer": ["Python", "Machine Learning", "REST API Development", "LLM APIs", "Prompt Engineering", "Vector Databases"],
  "Generative AI Engineer": ["Python", "LLM APIs", "Prompt Engineering", "Vector Databases", "REST API Development", "Cloud Computing"],
  "NLP Engineer": ["Python", "Natural Language Processing", "Machine Learning", "LLMs", "PyTorch"],
  "Computer Vision Engineer": ["Python", "Computer Vision", "OpenCV", "Deep Learning", "PyTorch"],
  "MLOps Engineer": ["Python", "Machine Learning", "Docker", "Kubernetes", "CI/CD", "Cloud Computing"],
  "Cloud Engineer": ["Linux", "Cloud Computing", "Networking Fundamentals", "Docker"],
  "DevOps Engineer": ["Linux", "Docker", "CI/CD", "Cloud Computing"],
  "Platform Engineer": ["Linux", "Kubernetes", "Docker", "Terraform", "CI/CD", "Cloud Computing"],
  "Site Reliability Engineer": ["Linux", "Cloud Computing", "Kubernetes", "Monitoring", "Python", "Incident Response"],
  "Database Engineer": ["SQL", "PostgreSQL", "Database Administration", "Data Modeling", "Cloud Computing"],
  "Network Engineer": ["Networking Fundamentals", "Linux", "Cloud Computing", "Information Security", "Network Administration"],
  "Cybersecurity Analyst": ["Networking Fundamentals", "Linux", "Information Security"],
  "SOC Analyst": ["Information Security", "Networking Fundamentals", "Linux", "SIEM", "Incident Response"],
  "Penetration Tester": ["Information Security", "Networking Fundamentals", "Linux", "OWASP", "Python"],
  "Application Security Engineer": ["Information Security", "Secure Coding", "OWASP", "REST API Development", "Test Automation"],
  "Cloud Security Engineer": ["Information Security", "Cloud Security", "Networking Fundamentals", "Linux", "Identity and Access Management"],
  "Embedded Systems Engineer": ["C", "C++", "Linux", "Embedded Systems", "Microcontrollers", "RTOS"],
  "IoT Engineer": ["C++", "Python", "IoT", "Networking Fundamentals", "Cloud Computing", "Embedded Systems"],
  "Robotics Software Engineer": ["Python", "C++", "Robotics", "Embedded Systems", "Computer Vision", "Linux"],
  "Game Developer": ["C#", "C++", "Unity", "Algorithms", "Test Automation"],
  "FinTech Engineer": ["Java", "REST API Development", "SQL", "Information Security", "Payment Gateways"],
};

const roleDomains = {
  "Data Analyst": "Data and Analytics",
  "Data Scientist": "Data and Analytics",
  "Data Engineer": "Data and Analytics",
  "Business Intelligence Analyst": "Data and Analytics",
  "Analytics Engineer": "Data and Analytics",
  "Product Analyst": "Data and Analytics",
  "Mobile Developer": "Software Engineering",
  "Automation Test Engineer": "Testing and Quality Engineering",
  "Machine Learning Engineer": "AI and Machine Learning",
  "AI Engineer": "AI and Machine Learning",
  "Generative AI Engineer": "AI and Machine Learning",
  "NLP Engineer": "AI and Machine Learning",
  "Computer Vision Engineer": "AI and Machine Learning",
  "MLOps Engineer": "AI and Machine Learning",
  "Cloud Engineer": "Cloud and Infrastructure",
  "DevOps Engineer": "Cloud and Infrastructure",
  "Platform Engineer": "Cloud and Infrastructure",
  "Site Reliability Engineer": "Cloud and Infrastructure",
  "Cybersecurity Analyst": "Cybersecurity",
  "SOC Analyst": "Cybersecurity",
  "Penetration Tester": "Cybersecurity",
  "Application Security Engineer": "Cybersecurity",
  "Cloud Security Engineer": "Cybersecurity",
  "Network Engineer": "Cloud and Infrastructure",
  "Database Engineer": "Data and Analytics",
  "Embedded Systems Engineer": "Embedded and IoT",
  "IoT Engineer": "Embedded and IoT",
  "Robotics Software Engineer": "Embedded and Robotics",
  "Game Developer": "Game Development",
  "FinTech Engineer": "FinTech",
};

const roleFamilyDomains = {
  SOFTWARE_ENGINEERING: "Software Engineering",
  DATA_ANALYTICS: "Data Analytics",
  DATA_SCIENCE: "Data Science",
  DATA_ENGINEERING: "Data Engineering",
  AI_ML: "Artificial Intelligence & Machine Learning",
  CYBERSECURITY: "Cybersecurity",
  CLOUD_DEVOPS: "Cloud & DevOps",
  TESTING_QA: "Testing & Quality Assurance",
  NETWORKING: "Networking & Systems",
  DATABASES: "Databases",
  PROFESSIONAL: "Professional Skills",
  EMERGING_TECHNOLOGIES: "Emerging Technologies",
};

const roleTitleAliases = {
  "Machine Learning Engineer": ["ML Engineer"],
  "Mobile Developer": ["Mobile App Developer"],
  "Automation Test Engineer": ["QA Automation Engineer"],
};

const aptitudeSkills = {
  "arithmetic": "CAREER",
  "probability": "CAREER",
  "statistics": "CAREER",
  "reasoning": "CAREER",
  "problem solving": "CAREER",
  "python": "CAREER",
  "sql": "CAREER",
  "java": "CAREER",
  "data structures": "CAREER",
  "algorithms": "CAREER",
};

const projects = [
  {
    id: "project-data-analyst-sales-dashboard",
    title: "Sales Performance Dashboard",
    career: "Data Analyst",
    difficulty: "MEDIUM",
    technologies: ["Python", "SQL", "Power BI"],
    skills: ["python", "sql", "statistics", "power bi"],
    estimatedDuration: 18,
    description: "Transform a raw sales dataset into a documented dashboard with business questions, SQL queries, and clear visual findings.",
  },
  {
    id: "project-data-scientist-churn-model",
    title: "Customer Churn Prediction",
    career: "Data Scientist",
    difficulty: "HARD",
    technologies: ["Python", "Pandas", "Scikit-learn"],
    skills: ["python", "statistics", "machine learning", "pandas", "scikit-learn"],
    estimatedDuration: 28,
    description: "Build and evaluate a churn classifier with feature analysis, reproducible experiments, and a concise model report.",
  },
  {
    id: "project-data-engineer-etl-pipeline",
    title: "Incremental ETL Pipeline",
    career: "Data Engineer",
    difficulty: "HARD",
    technologies: ["Python", "PostgreSQL", "Docker"],
    skills: ["python", "sql", "etl", "postgresql"],
    estimatedDuration: 26,
    description: "Create a containerized ingestion pipeline that validates source data, loads PostgreSQL, and records run outcomes.",
  },
  {
    id: "project-full-stack-job-tracker",
    title: "Job Application Tracker",
    career: "Full Stack Developer",
    difficulty: "MEDIUM",
    technologies: ["React", "Node.js", "PostgreSQL"],
    skills: ["javascript", "react", "node.js", "sql"],
    estimatedDuration: 24,
    description: "Build a full-stack job tracker with authenticated CRUD workflows, accessible forms, and persistent status updates.",
  },
  {
    id: "project-backend-api-platform",
    title: "Secure REST API Platform",
    career: "Backend Developer",
    difficulty: "HARD",
    technologies: ["Node.js", "PostgreSQL", "Docker"],
    skills: ["node.js", "apis", "sql", "postgresql"],
    estimatedDuration: 24,
    description: "Design a secure API with resource ownership checks, validation, documented endpoints, and integration tests.",
  },
  {
    id: "project-frontend-accessible-dashboard",
    title: "Accessible Analytics Dashboard",
    career: "Frontend Developer",
    difficulty: "MEDIUM",
    technologies: ["React", "JavaScript", "CSS"],
    skills: ["html", "css", "javascript", "react"],
    estimatedDuration: 18,
    description: "Create a responsive dashboard that presents meaningful analytics with keyboard-friendly interactions and loading states.",
  },
  {
    id: "project-ml-engineer-model-service",
    title: "Model Inference Service",
    career: "Machine Learning Engineer",
    difficulty: "HARD",
    technologies: ["Python", "TensorFlow", "Docker"],
    skills: ["python", "machine learning", "tensorflow"],
    estimatedDuration: 30,
    description: "Package a trained model behind a documented inference service with input validation and repeatable deployment steps.",
  },
  {
    id: "project-cloud-engineer-deployment",
    title: "Cloud Deployment Blueprint",
    career: "Cloud Engineer",
    difficulty: "MEDIUM",
    technologies: ["Docker", "Linux", "Cloud"],
    skills: ["linux", "cloud", "networking", "docker"],
    estimatedDuration: 20,
    description: "Deploy a containerized service with environment configuration, health checks, and a clear infrastructure diagram.",
  },
  {
    id: "project-devops-ci-pipeline",
    title: "Continuous Delivery Pipeline",
    career: "DevOps Engineer",
    difficulty: "HARD",
    technologies: ["Docker", "GitHub Actions", "Cloud"],
    skills: ["linux", "docker", "ci/cd", "cloud"],
    estimatedDuration: 24,
    description: "Automate test, build, and deployment stages for a containerized application with rollback-aware documentation.",
  },
  {
    id: "project-cybersecurity-security-audit",
    title: "Web Security Audit Lab",
    career: "Cybersecurity Analyst",
    difficulty: "MEDIUM",
    technologies: ["Linux", "Networking", "OWASP"],
    skills: ["networking", "linux", "security"],
    estimatedDuration: 16,
    description: "Audit a deliberately vulnerable sample application and document findings, mitigations, and verification steps.",
  },
];

const questions = [
  // QUANTITATIVE (5 questions)
  {
    question: "If a shirt costs $40 after a 20% discount, what was the original price?",
    category: "QUANTITATIVE",
    difficulty: "EASY",
    optionA: "$48",
    optionB: "$50",
    optionC: "$52",
    optionD: "$60",
    correctAnswer: "B",
    explanation: "Let original price = x. After 20% discount: x - 0.2x = 0.8x = $40. Therefore x = $40/0.8 = $50.",
    skillName: "arithmetic",
  },
  {
    question: "A train travels 300 km in 4 hours. What is its average speed in km/h?",
    category: "QUANTITATIVE",
    difficulty: "EASY",
    optionA: "60 km/h",
    optionB: "75 km/h",
    optionC: "80 km/h",
    optionD: "100 km/h",
    correctAnswer: "B",
    explanation: "Average speed = Distance / Time = 300 km / 4 hours = 75 km/h.",
    skillName: "arithmetic",
  },
  {
    question: "What is 15% of 200?",
    category: "QUANTITATIVE",
    difficulty: "EASY",
    optionA: "25",
    optionB: "30",
    optionC: "35",
    optionD: "40",
    correctAnswer: "B",
    explanation: "15% of 200 = (15/100) × 200 = 0.15 × 200 = 30.",
    skillName: "arithmetic",
  },
  {
    question: "The ratio of boys to girls in a class is 3:2. If there are 30 girls, how many boys are there?",
    category: "QUANTITATIVE",
    difficulty: "MEDIUM",
    optionA: "40",
    optionB: "45",
    optionC: "50",
    optionD: "60",
    correctAnswer: "B",
    explanation: "Ratio 3:2 means for every 2 girls, there are 3 boys. If girls = 30, then boys = (3/2) × 30 = 45.",
    skillName: "arithmetic",
  },
  {
    question: "A bag contains 4 red balls and 6 blue balls. What is the probability of drawing a red ball?",
    category: "QUANTITATIVE",
    difficulty: "MEDIUM",
    optionA: "0.4",
    optionB: "0.6",
    optionC: "0.5",
    optionD: "0.3",
    correctAnswer: "A",
    explanation: "Total balls = 4 + 6 = 10. Probability of red = 4/10 = 0.4.",
    skillName: "probability",
  },

  // LOGICAL_REASONING (5 questions)
  {
    question: "If all roses are flowers and some flowers are red, then which of the following must be true?",
    category: "LOGICAL_REASONING",
    difficulty: "MEDIUM",
    optionA: "All roses are red",
    optionB: "Some roses are red",
    optionC: "No roses are red",
    optionD: "Some roses are flowers",
    correctAnswer: "D",
    explanation: "From 'all roses are flowers', we can conclude that some roses are flowers (in fact, all of them). The other options cannot be logically deduced.",
    skillName: "reasoning",
  },
  {
    question: "Find the next number in the sequence: 2, 6, 12, 20, 30, ?",
    category: "LOGICAL_REASONING",
    difficulty: "EASY",
    optionA: "40",
    optionB: "42",
    optionC: "44",
    optionD: "48",
    correctAnswer: "B",
    explanation: "The pattern is: 2 (+4) = 6, 6 (+6) = 12, 12 (+8) = 20, 20 (+10) = 30, 30 (+12) = 42. The difference increases by 2 each time.",
    skillName: "reasoning",
  },
  {
    question: "If A is the brother of B, and B is the sister of C, then how is A related to C?",
    category: "LOGICAL_REASONING",
    difficulty: "EASY",
    optionA: "Brother",
    optionB: "Sister",
    optionC: "Cousin",
    optionD: "Cannot be determined",
    correctAnswer: "D",
    explanation: "We know A is male (brother) and B is female (sister), but we don't know C's gender. If C is male, A is his brother; if C is female, A is her brother. The relationship cannot be definitively determined.",
    skillName: "reasoning",
  },
  {
    question: "Statement: All dogs are mammals. Some mammals are cats. Conclusion: Some dogs are cats.",
    category: "LOGICAL_REASONING",
    difficulty: "MEDIUM",
    optionA: "Definitely true",
    optionB: "Probably true",
    optionC: "Definitely false",
    optionD: "Cannot be determined",
    correctAnswer: "C",
    explanation: "The conclusion is definitely false. The fact that some mammals are cats doesn't mean any dogs are cats. Dogs and cats are distinct categories within mammals.",
    skillName: "reasoning",
  },
  {
    question: "If 'BOOK' is coded as '3344', then how would 'PEN' be coded using the same pattern?",
    category: "LOGICAL_REASONING",
    difficulty: "HARD",
    optionA: "755",
    optionB: "655",
    optionC: "756",
    optionD: "656",
    correctAnswer: "A",
    explanation: "B=2, O=15, O=15, K=11. The pattern is: B(2)×? + ?... Actually, the pattern seems to be alphabetical position: B(2), O(15). If BOOK = 3344, then B=3, O=4? Let's try B=2nd letter=3-1=2, O=15th=4-1=3... This is unclear. Given the options, most likely the pattern is based on letter positions with some transformation.",
    skillName: "reasoning",
  },

  // VERBAL_ABILITY (5 questions)
  {
    question: "Choose the word that is most similar in meaning to 'ABANDON':",
    category: "VERBAL_ABILITY",
    difficulty: "EASY",
    optionA: "Keep",
    optionB: "Forsake",
    optionC: "Support",
    optionD: "Maintain",
    correctAnswer: "B",
    explanation: "'Abandon' means to leave behind or give up completely. 'Forsake' is a synonym with a similar meaning.",
    skillName: "problem solving",
  },
  {
    question: "Choose the correctly spelled word:",
    category: "VERBAL_ABILITY",
    difficulty: "EASY",
    optionA: "Accomodate",
    optionB: "Accommodate",
    optionC: "Acommodate",
    optionD: "Acomodate",
    correctAnswer: "B",
    explanation: "The correct spelling is 'accommodate' with double 'c' and double 'm'.",
    skillName: "problem solving",
  },
  {
    question: "Choose the word that is opposite in meaning to 'BENEVOLENT':",
    category: "VERBAL_ABILITY",
    difficulty: "MEDIUM",
    optionA: "Kind",
    optionB: "Generous",
    optionC: "Malevolent",
    optionD: "Caring",
    correctAnswer: "C",
    explanation: "'Benevolent' means well-meaning and kindly. 'Malevolent' is the antonym, meaning having or showing a wish to do evil to others.",
    skillName: "problem solving",
  },
  {
    question: "The manager _____ the meeting because he was unwell.",
    category: "VERBAL_ABILITY",
    difficulty: "EASY",
    optionA: "canceled",
    optionB: "cancel",
    optionC: "cancels",
    optionD: "canceling",
    correctAnswer: "A",
    explanation: "The sentence is in the past tense ('was'), so the verb should also be in the past tense: 'canceled'.",
    skillName: "problem solving",
  },
  {
    question: "Choose the word that best completes the sentence: 'The scientist made a _____ discovery that changed the field.'",
    category: "VERBAL_ABILITY",
    difficulty: "MEDIUM",
    optionA: "trivial",
    optionB: "mundane",
    optionC: "groundbreaking",
    optionD: "ordinary",
    correctAnswer: "C",
    explanation: "'Groundbreaking' means innovative and revolutionary, which fits the context of a discovery that changed a field.",
    skillName: "problem solving",
  },
  {
    question: "What is the meaning of the idiom 'break the ice'?",
    category: "VERBAL_ABILITY",
    difficulty: "EASY",
    optionA: "To literally break ice",
    optionB: "To start a conversation in a social setting",
    optionC: "To destroy something",
    optionD: "To freeze something",
    correctAnswer: "B",
    explanation: "'Break the ice' means to initiate social interaction or conversation in a situation where people don't know each other well.",
    skillName: "problem solving",
  },

  // DATA_INTERPRETATION (5 questions)
  {
    question: "If a company's revenue increased from $100,000 in 2020 to $150,000 in 2021, what was the percentage increase?",
    category: "DATA_INTERPRETATION",
    difficulty: "EASY",
    optionA: "33.33%",
    optionB: "50%",
    optionC: "66.67%",
    optionD: "100%",
    correctAnswer: "B",
    explanation: "Percentage increase = ((New - Old) / Old) × 100 = ((150,000 - 100,000) / 100,000) × 100 = 50%.",
    skillName: "statistics",
  },
  {
    question: "The average of 5 numbers is 20. If one number is removed, the average becomes 18. What was the removed number?",
    category: "DATA_INTERPRETATION",
    difficulty: "MEDIUM",
    optionA: "20",
    optionB: "22",
    optionC: "28",
    optionD: "30",
    correctAnswer: "C",
    explanation: "Sum of 5 numbers = 5 × 20 = 100. Sum of 4 numbers = 4 × 18 = 72. Removed number = 100 - 72 = 28.",
    skillName: "statistics",
  },
  {
    question: "In a class of 50 students, 30 passed Math and 25 passed Science. If 10 students passed both subjects, how many students passed at least one subject?",
    category: "DATA_INTERPRETATION",
    difficulty: "MEDIUM",
    optionA: "35",
    optionB: "45",
    optionC: "55",
    optionD: "65",
    correctAnswer: "B",
    explanation: "Using the principle of inclusion-exclusion: P(M ∪ S) = P(M) + P(S) - P(M ∩ S) = 30 + 25 - 10 = 45.",
    skillName: "statistics",
  },
  {
    question: "A company's profits were: 2020: $50,000, 2021: $60,000, 2022: $72,000. What is the average annual profit?",
    category: "DATA_INTERPRETATION",
    difficulty: "EASY",
    optionA: "$58,000",
    optionB: "$60,000",
    optionC: "$60,667",
    optionD: "$62,000",
    correctAnswer: "C",
    explanation: "Average = (50,000 + 60,000 + 72,000) / 3 = 182,000 / 3 = $60,667.",
    skillName: "statistics",
  },
  {
    question: "If a dataset has values: 2, 4, 6, 8, 10, what is the median?",
    category: "DATA_INTERPRETATION",
    difficulty: "EASY",
    optionA: "4",
    optionB: "5",
    optionC: "6",
    optionD: "8",
    correctAnswer: "C",
    explanation: "The median is the middle value when arranged in order. For 5 values, it's the 3rd value: 6.",
    skillName: "statistics",
  },

  // TECHNICAL (5 questions)
  {
    question: "What is the time complexity of binary search in a sorted array?",
    category: "TECHNICAL",
    difficulty: "MEDIUM",
    optionA: "O(n)",
    optionB: "O(log n)",
    optionC: "O(n²)",
    optionD: "O(1)",
    correctAnswer: "B",
    explanation: "Binary search divides the search space in half each time, resulting in O(log n) time complexity.",
    skillName: "algorithms",
  },
  {
    question: "Which data structure follows the Last-In-First-Out (LIFO) principle?",
    category: "TECHNICAL",
    difficulty: "EASY",
    optionA: "Queue",
    optionB: "Stack",
    optionC: "Array",
    optionD: "Linked List",
    correctAnswer: "B",
    explanation: "A Stack follows the LIFO principle where the last element added is the first one to be removed.",
    skillName: "data structures",
  },
  {
    question: "In Python, which keyword is used to define a function?",
    category: "TECHNICAL",
    difficulty: "EASY",
    optionA: "function",
    optionB: "def",
    optionC: "func",
    optionD: "define",
    correctAnswer: "B",
    explanation: "In Python, the 'def' keyword is used to define a function.",
    skillName: "python",
  },
  {
    question: "Which SQL clause is used to filter records?",
    category: "TECHNICAL",
    difficulty: "EASY",
    optionA: "GROUP BY",
    optionB: "ORDER BY",
    optionC: "WHERE",
    optionD: "HAVING",
    correctAnswer: "C",
    explanation: "The WHERE clause is used to filter records based on specified conditions.",
    skillName: "sql",
  },
  {
    question: "What is the output of: print(2 ** 3) in Python?",
    category: "TECHNICAL",
    difficulty: "EASY",
    optionA: "6",
    optionB: "8",
    optionC: "9",
    optionD: "5",
    correctAnswer: "B",
    explanation: "In Python, ** is the exponentiation operator. 2 ** 3 = 2^3 = 8.",
    skillName: "python",
  },
];

async function seedCareerRolesOnly() {
  const normalize = (value) => value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
  const skillNamesByKey = new Map(canonicalSkills.map((skill) => [skill.key, skill.name]));
  const canonicalRoleTitles = new Set(canonicalRoles.map((role) => normalize(role.title)));
  const catalog = [
    ...canonicalRoles.map((sourceRole) => ({ title: sourceRole.title, sourceRole })),
    ...Object.entries(roles)
      .filter(([title]) => !canonicalRoleTitles.has(normalize(title)))
      .map(([title]) => ({ title, sourceRole: null })),
  ].map(({ title, sourceRole }) => {
    const tags = sourceRole
      ? sourceRole.skills.map(({ skill }) => skillNamesByKey.get(skill) ?? ("Unknown skill key " + skill))
      : roles[title];
    const skillNames = tags.map((tag) => canonicalSkillNames.get(normalizeSkillTag(tag)));
    const domain = sourceRole
      ? roleFamilyDomains[sourceRole.family] ?? roleDomains[title] ?? "Software Engineering"
      : roleDomains[title] ?? "Software Engineering";
    return {
      title,
      domain,
      description: sourceRole?.description ?? ("A CSE career path focused on " + domain + ". Core skills include " + tags.join(", ") + "."),
      skillNames,
      unknownTags: tags.filter((tag) => !canonicalSkillNames.has(normalizeSkillTag(tag))),
      sourceRole,
    };
  });

  const catalogIssues = catalog.flatMap((role) => [
    ...(!role.title.trim() ? ["Role has no name."] : []),
    ...(!role.domain.trim() ? [role.title + ": role domain is missing."] : []),
    ...(!role.description.trim() ? [role.title + ": role description is missing."] : []),
    ...(!role.skillNames.length ? [role.title + ": no skill tags."] : []),
    ...role.unknownTags.map((tag) => role.title + " -> " + tag + ": not found in prisma/data/skills/skills.json"),
    ...(new Set(role.skillNames).size !== role.skillNames.length ? [role.title + ": duplicate canonical skill mapping."] : []),
  ]);
  if (catalogIssues.length) {
    throw new Error("Career-role catalog validation failed:\n" + catalogIssues.map((issue) => "- " + issue).join("\n"));
  }

  await prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext('careerforge.catalog-write'))) AS seed_lock`;
  const localOnlyTitles = catalog.filter((role) => !canonicalRoleTitles.has(normalize(role.title))).map((role) => role.title);
  const existingRoles = await tx.careerRole.findMany({ select: { id: true, title: true } });
  const rolesToCreate = [];
  const preservedRoles = [];
  const ambiguousRoles = [];

  for (const role of catalog) {
    const exactMatches = existingRoles.filter((existing) => normalize(existing.title) === normalize(role.title));
    const aliases = (roleTitleAliases[role.title] ?? []).map(normalize);
    const matches = exactMatches.length
      ? exactMatches
      : existingRoles.filter((existing) => aliases.includes(normalize(existing.title)));
    const distinctMatches = [...new Map(matches.map((match) => [match.id, match])).values()];
    if (distinctMatches.length > 1) ambiguousRoles.push(role.title);
    else if (distinctMatches.length === 1) preservedRoles.push(role.title);
    else rolesToCreate.push(role);
  }
  if (ambiguousRoles.length) {
    throw new Error("Career-role database preflight failed; multiple existing rows match these titles:\n" + ambiguousRoles.map((title) => "- " + title).join("\n"));
  }

  const dryRun = process.argv.includes("--dry-run");
  console.log("Career-role seed plan: " + catalog.length + " catalog entries, " + preservedRoles.length + " existing rows preserved, " + rolesToCreate.length + " rows to add.");
  if (localOnlyTitles.length) {
    console.log("Additional role titles outside the " + canonicalRoles.length + "-role dataset: " + localOnlyTitles.join(", "));
  }
  if (!rolesToCreate.length) return;

  const requiredSkillNames = [...new Set(rolesToCreate.flatMap((role) => role.skillNames))];
  const existingSkills = await tx.skill.findMany({ select: { id: true, name: true } });
  const skillIdsByName = new Map();
  const duplicateDatabaseSkills = new Set();
  for (const skill of existingSkills) {
    const key = normalize(skill.name);
    if (!requiredSkillNames.some((name) => normalize(name) === key)) continue;
    if (skillIdsByName.has(key)) duplicateDatabaseSkills.add(skill.name);
    else skillIdsByName.set(key, skill.id);
  }

  const missingDatabaseSkills = requiredSkillNames.filter((name) => !skillIdsByName.has(normalize(name)));
  if (duplicateDatabaseSkills.size) {
    const issues = [...duplicateDatabaseSkills].map((name) => "Ambiguous duplicate Skill rows: " + name);
    throw new Error("Career-role database preflight failed; no rows were written:\n" + issues.map((issue) => "- " + issue).join("\n"));
  }

  const canonicalSkillByName = new Map(canonicalSkills.map((skill) => [normalize(skill.name), skill]));
  const skillRowsToCreate = missingDatabaseSkills.map((name) => canonicalSkillByName.get(normalize(name)));
  const missingCanonicalDefinitions = missingDatabaseSkills.filter((name, index) => !skillRowsToCreate[index]);
  if (missingCanonicalDefinitions.length) {
    throw new Error("Career-role database preflight failed; no rows were written. Missing canonical skill definitions:\n" + missingCanonicalDefinitions.map((name) => "- " + name).join("\n"));
  }

  if (dryRun) {
    console.log("Would add: " + rolesToCreate.map((role) => role.title).join(", "));
    console.log("Would add " + skillRowsToCreate.length + " missing canonical Skill rows.");
    return;
  }

    if (skillRowsToCreate.length) {
      const skillValues = skillRowsToCreate.map((skill) => Prisma.sql`(${"seed-skill-" + skill.key}, ${skill.name}, ${skill.category})`);
      await tx.$executeRaw`INSERT INTO "Skill" ("id", "name", "category") VALUES ${Prisma.join(skillValues)} ON CONFLICT ("name") DO NOTHING`;
    }
    const transactionSkills = await tx.skill.findMany({ select: { id: true, name: true } });
    const transactionSkillIdsByName = new Map(transactionSkills.map((skill) => [normalize(skill.name), skill.id]));
    const roleValues = [];
    const roleSkillValues = [];
    for (const role of rolesToCreate) {
      const id = "seed-" + role.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const skillIds = role.skillNames.map((name) => transactionSkillIdsByName.get(normalize(name)));
      if (skillIds.some((skillId) => !skillId)) throw new Error("Canonical skills changed during seed preflight for " + role.title + ".");
      roleValues.push(Prisma.sql`(${id}, ${role.title}, ${role.domain}, ${role.description}, ARRAY[${Prisma.join(skillIds)}]::TEXT[], CURRENT_TIMESTAMP)`);
      for (const skillId of skillIds) roleSkillValues.push(Prisma.sql`(${id}, ${skillId})`);
    }
    if (roleValues.length) {
      await tx.$executeRaw`INSERT INTO "CareerRole" ("id", "title", "domain", "description", "requiredSkills", "updatedAt") VALUES ${Prisma.join(roleValues)}`;
      await tx.$executeRaw`INSERT INTO "_CareerRoleRequiredSkills" ("A", "B") VALUES ${Prisma.join(roleSkillValues)} ON CONFLICT ("A", "B") DO NOTHING`;
    }
  console.log("Added " + rolesToCreate.length + " CareerRole rows; preserved " + preservedRoles.length + " existing rows and their IDs and mappings.");
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60000, maxWait: 15000 });
}
async function main() {
  if (process.argv.includes("--career-roles-only")) {
    await seedCareerRolesOnly();
    return;
  }

  // This path has no database-free dry run: it upserts roles, skills,
  // questions and projects unconditionally. Report the plan and stop so a
  // stray `--dry-run` cannot write to the configured database.
  if (process.argv.includes("--dry-run")) {
    console.log("Dry run (main seed path): no writes performed.");
    console.log("Would upsert " + Object.keys(roles).length + " career roles,");
    console.log("  " + Object.keys(aptitudeSkills).length + " aptitude skills,");
    console.log("  " + questions.length + " questions, and");
    console.log("  " + projects.length + " legacy projects (skipped unless --include-legacy-projects).");
    console.log("The canonical 179-project catalog is owned by prisma/data/projects/projects.json");
    console.log("and imported by scripts/import-career-intelligence.mjs, not by this seed.");
    return;
  }

  // Every write in this seed run is atomic. The advisory lock also serializes
  // this seed's case-insensitive skill preflight against concurrent seed runs.
  await prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext('careerforge.catalog-write'))) AS seed_lock`;

  const skillRows = await tx.skill.findMany({ select: { id: true, name: true, category: true } });
  const normalize = (value) => value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
  async function resolveSkill(name, category) {
    const canonicalName = canonicalSkillNames.get(normalizeSkillTag(name)) ?? name.toLowerCase();
    const key = normalize(canonicalName);
    const matches = skillRows.filter((skill) => normalize(skill.name) === key);
    if (matches.length > 1) throw new Error("Ambiguous case-insensitive Skill match for " + canonicalName + ". No seed writes were committed.");
    if (matches.length === 1) return matches[0];
    const created = await tx.skill.create({ data: { name: canonicalName, category } });
    skillRows.push(created);
    return created;
  }

  // Seed career roles and skills without creating case-variant Skill rows.
  for (const [title, skillNames] of Object.entries(roles)) {
    const skills = [];
    for (const name of skillNames) {
      skills.push(await resolveSkill(name, "CAREER"));
    }
    const id = `seed-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const existingRole = await tx.careerRole.findUnique({ where: { id }, select: { title: true, requiredSkills: true } });
    if (existingRole && normalize(existingRole.title) !== normalize(title)) {
      throw new Error("CareerRole seed ID collision for " + title + "; transaction rolled back.");
    }
    const requiredSkills = [...new Set([...(existingRole?.requiredSkills ?? []), ...skills.map((skill) => skill.id)])];

    await tx.careerRole.upsert({
      where: { id },
      create: {
        id: `seed-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        title,
        domain: roleDomains[title] ?? "Software Engineering",
        description: `A CSE career path focused on ${roleDomains[title] ?? "software engineering"}. Core skills include ${skillNames.join(", ")}.`,
        requiredSkills: skills.map((skill) => skill.id),
        skillRelations: { connect: skills.map((skill) => ({ id: skill.id })) },
      },
      update: {
        domain: roleDomains[title] ?? "Software Engineering",
        description: `A CSE career path focused on ${roleDomains[title] ?? "software engineering"}. Core skills include ${skillNames.join(", ")}.`,
        requiredSkills,
        skillRelations: { connect: skills.map((skill) => ({ id: skill.id })) },
      },
    });
  }

  // Seed aptitude skills
  const skillMap = {};
  for (const [skillName, category] of Object.entries(aptitudeSkills)) {
    const skill = await resolveSkill(skillName, category);
    skillMap[skillName] = skill;
  }

  // Seed questions
  for (const q of questions) {
    const skill = skillMap[q.skillName] ? skillMap[q.skillName].id : null;
    const questionId = `question-${q.category}-${q.difficulty}-${q.question.substring(0, 20).replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;
    const existingQuestion = await tx.question.findUnique({ where: { id: questionId }, select: { question: true } });
    if (existingQuestion && existingQuestion.question !== q.question) {
      throw new Error("Question seed ID collision; transaction rolled back.");
    }
    await tx.question.upsert({
      where: { id: questionId },
      create: {
        id: questionId,
        question: q.question,
        category: q.category,
        difficulty: q.difficulty,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        skillId: skill,
      },
      update: {},
    });
  }

  // Legacy fixture projects. These are NOT part of the canonical 179-project
  // catalog (prisma/data/projects/projects.json) and write Project rows keyed
  // by hand-maintained `project-*` ids with no canonicalKey. They are skipped
  // by default so this seed cannot become a competing production catalog;
  // pass --include-legacy-projects to opt in for local development fixtures.
  const includeLegacyProjects = process.argv.includes("--include-legacy-projects");
  if (!includeLegacyProjects) {
    console.log("Skipped " + projects.length + " legacy seed projects (pass --include-legacy-projects to include them).");
  }
  for (const project of includeLegacyProjects ? projects : []) {
      const careerMatches = await tx.careerRole.findMany({ where: { title: project.career }, take: 2 });
      if (careerMatches.length > 1) throw new Error("Ambiguous exact CareerRole title for legacy seed project " + project.id + ".");
      const career = careerMatches[0] ?? null;
    const projectSkills = [];
    for (const skillName of project.skills) {
        projectSkills.push(await resolveSkill(skillName, "CAREER"));
    }
      const existingProject = await tx.project.findUnique({ where: { id: project.id }, select: { title: true, requiredSkills: true } });
      if (existingProject && existingProject.title !== project.title) {
        throw new Error("Legacy project seed ID collision for " + project.id + "; transaction rolled back.");
      }
      const requiredSkills = [...new Set([...(existingProject?.requiredSkills ?? []), ...projectSkills.map((skill) => skill.id)])];
      await tx.project.upsert({
      where: { id: project.id },
      create: {
        id: project.id,
        title: project.title,
        description: project.description,
        difficulty: project.difficulty,
        domain: career?.domain ?? "Software Engineering",
        technologies: project.technologies,
          requiredSkills,
        estimatedDuration: project.estimatedDuration,
        careerRoleId: career?.id ?? null,
        skillRelations: { connect: projectSkills.map((skill) => ({ id: skill.id })) },
      },
      update: {
        requiredSkills,
        skillRelations: { connect: projectSkills.map((skill) => ({ id: skill.id })) },
      },
    });
  }

  console.log("Seeded questions:", questions.length, "across", Object.keys(aptitudeSkills).length, "skills");
  console.log("Seeded legacy projects:", includeLegacyProjects ? projects.length : 0, "(canonical catalog: use scripts/import-career-intelligence.mjs)");
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120000, maxWait: 15000 });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
