// Pure README analysis — no server-only imports so it is unit-testable.
// README content is untrusted GitHub data: we only extract section presence
// and technology mentions; nothing is executed or treated as instructions.

export interface ReadmeAnalysis {
  length: number;
  sections: {
    purpose: boolean;
    problemStatement: boolean;
    features: boolean;
    techStack: boolean;
    installation: boolean;
    usage: boolean;
    screenshots: boolean;
    apiDocumentation: boolean;
    deployment: boolean;
    contributing: boolean;
  };
  missingSections: string[];
  /** Technologies mentioned in the README text (documentation evidence). */
  mentionedTechnologies: string[];
  hasHeading: boolean;
}

const SECTION_PATTERNS: Array<{ key: keyof ReadmeAnalysis["sections"]; label: string; patterns: RegExp[] }> = [
  { key: "purpose", label: "Purpose / overview", patterns: [/^#{1,3}\s.*(about|overview|introduction|what is|about this)/im, /\bthis (project|repo|application) (is|helps|provides|aims)/i] },
  { key: "problemStatement", label: "Problem statement", patterns: [/^#{1,3}\s.*(problem|motivation|why)/im, /\b(problem|challenge|motivation)\b/i] },
  { key: "features", label: "Features", patterns: [/^#{1,3}\s.*(feature|what.*(do|does|can)|functionality|capabilit)/im, /\bfeatures?\b/im] },
  { key: "techStack", label: "Tech stack", patterns: [/^#{1,3}\s.*(tech|stack|technolog|built with|framework)/im, /\b(react|next\.?js|node\.?js|python|django|flask|fastapi|spring|docker|kubernetes|postgresql|mysql|mongodb|tailwind|typescript|javascript)\b/i] },
  { key: "installation", label: "Installation", patterns: [/^#{1,3}\s.*(install|setup|getting started|prerequisites|requirements)/im, /\b(npm install|pip install|yarn add|docker run|clone)\b/i] },
  { key: "usage", label: "Usage / run instructions", patterns: [/^#{1,3}\s.*(usage|how to (run|use)|run|demo|example)/im, /\b(npm (run )?dev|npm start|python .*\.py|uvicorn|docker compose up)\b/i] },
  { key: "screenshots", label: "Screenshots / demo media", patterns: [/!\[[^\]]*\]\([^)]+\.(png|jpe?g|gif|webp|svg)/i, /https?:\/\/[^\s)]+\.(png|jpe?g|gif|webp)/i, /demo|screenshot|screen shot/i] },
  { key: "apiDocumentation", label: "API documentation", patterns: [/^#{1,3}\s.*(api|endpoint|swagger|rest)/im, /\b(GET|POST|PUT|DELETE)\s+\//i] },
  { key: "deployment", label: "Deployment", patterns: [/^#{1,3}\s.*(deploy|host|production|environment)/im, /\b(vercel|netlify|render|heroku|aws|azure|gcp|fly\.io)\b/i] },
  { key: "contributing", label: "Contributing guidelines", patterns: [/^#{1,3}\s.*(contribut|develop)/im, /\bcontributing\.md|pull request|code of conduct\b/i] },
];

const TECH_MENTIONS: Record<string, RegExp> = {
  "React": /\breact\b/i,
  "Next.js": /\bnext\.?js\b/i,
  "Vue": /\bvue\b/i,
  "Angular": /\bangular\b/i,
  "Node.js": /\bnode\.?js\b/i,
  "Express": /\bexpress\b/i,
  "Python": /\bpython\b/i,
  "Django": /\bdjango\b/i,
  "Flask": /\bflask\b/i,
  "FastAPI": /\bfastapi\b/i,
  "Java": /\bjava\b(?!script)/i,
  "Spring Boot": /\bspring ?boot\b/i,
  "TypeScript": /\btypescript\b/i,
  "JavaScript": /\bjavascript\b/i,
  "PostgreSQL": /\bpostgres(ql)?\b/i,
  "MySQL": /\bmysql\b/i,
  "MongoDB": /\bmongo(db)?\b/i,
  "Redis": /\bredis\b/i,
  "Docker": /\bdocker\b/i,
  "Kubernetes": /\bkubernetes\b|\bk8s\b/i,
  "Tailwind CSS": /\btailwind\b/i,
  "GraphQL": /\bgraphql\b/i,
  "TensorFlow": /\btensorflow\b|\btf\b/i,
  "PyTorch": /\bpytorch\b|\btorch\b/i,
  "scikit-learn": /\bscikit[- ]?learn\b|\bsklearn\b/i,
  "Pandas": /\bpandas\b/i,
  "NumPy": /\bnumpy\b/i,
  "AWS": /\baws\b|amazon web services/i,
  "Firebase": /\bfirebase\b/i,
  "Prisma": /\bprisma\b/i,
  "Jest": /\bjest\b/i,
  "Playwright": /\bplaywright\b/i,
  "Cypress": /\bcypress\b/i,
  "Vitest": /\bvitest\b/i,
  "pytest": /\bpytest\b/i,
  "JUnit": /\bjunit\b/i,
  "Redux": /\bredux\b/i,
  "Vite": /\bvite\b/i,
  "Webpack": /\bwebpack\b/i,
  "Terraform": /\bterraform\b/i,
  "Jenkins": /\bjenkins\b/i,
  "Azure": /\bazure\b|microsoft azure/i,
  "Google Cloud": /\bgoogle cloud\b|\bgcp\b/i,
  "Supabase": /\bsupabase\b/i,
  "Neon": /\bneon postgres\b|\bneon database\b/i,
  "SQL": /\bsql\b/i,
  "Elasticsearch": /\belasticsearch\b/i,
};

export function analyzeReadme(readmeText: string | null | undefined): ReadmeAnalysis | null {
  if (!readmeText || readmeText.trim().length === 0) return null;
  const text = readmeText.slice(0, 50_000);
  const sections = {} as ReadmeAnalysis["sections"];
  const missingSections: string[] = [];

  for (const { key, label, patterns } of SECTION_PATTERNS) {
    const found = patterns.some((p) => p.test(text));
    sections[key] = found;
    if (!found) missingSections.push(label);
  }

  const mentionedTechnologies = Object.entries(TECH_MENTIONS)
    .filter(([, pattern]) => pattern.test(text))
    .map(([name]) => name);

  return {
    length: readmeText.length,
    sections,
    missingSections,
    mentionedTechnologies,
    hasHeading: /^#{1,2}\s/m.test(text),
  };
}
