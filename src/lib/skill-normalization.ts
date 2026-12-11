export function normalizeSkillName(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
}

export function parseUniqueSkillNames(value: string): string[] {
  return [...new Set(value.split(",").map(normalizeSkillName).filter(Boolean))];
}

const SKILL_ALIAS_MAP: Record<string, string> = {
  "js": "javascript",
  "ecmascript": "javascript",
  "ts": "typescript",
  "py": "python",
  "python3": "python",
  "postgres": "postgresql",
  "pgsql": "postgresql",
  "reactjs": "react",
  "react.js": "react",
  "nextjs": "next.js",
  "next js": "next.js",
  "next": "next.js",
  "nodejs": "node.js",
  "node js": "node.js",
  "node": "node.js",
  "dsa": "data structures",
  "data structures and algorithms": "data structures",
  "data structures & algorithms": "data structures",
  "oop": "object-oriented programming",
  "object oriented programming": "object-oriented programming",
  "k8s": "kubernetes",
  "ml": "machine learning",
  "cpp": "c++",
  "csharp": "c#",
  "restful api": "rest apis",
  "rest api": "rest apis",
  "tailwind": "tailwind css",
  "tailwindcss": "tailwind css",
};

const EXTRACTABLE_SKILLS: Array<{ label: string; pattern: RegExp }> = [
  { label: "Python", pattern: /\bpython(?:3)?\b/i },
  { label: "SQL", pattern: /\bsql\b/i },
  { label: "PostgreSQL", pattern: /\b(?:postgresql|postgres|pgsql)\b/i },
  { label: "Data Structures", pattern: /\b(?:data structures(?:\s*(?:&|and)\s*algorithms)?|dsa)\b/i },
  { label: "JavaScript", pattern: /\b(?:javascript|ecmascript|js)\b/i },
  { label: "TypeScript", pattern: /\b(?:typescript|ts)\b/i },
  { label: "React", pattern: /\b(?:react(?:\.js|js)?)\b/i },
  { label: "Next.js", pattern: /\b(?:next\.js|nextjs)\b/i },
  { label: "Node.js", pattern: /\b(?:node\.js|nodejs)\b/i },
  { label: "Java", pattern: /\bjava\b/i },
  { label: "C++", pattern: /(?:^|[\s,(/])c\+\+(?:$|[\s,)./])/i },
  { label: "C#", pattern: /(?:^|[\s,(/])c#(?:$|[\s,)./])/i },
  { label: "Docker", pattern: /\bdocker\b/i },
  { label: "Kubernetes", pattern: /\b(?:kubernetes|k8s)\b/i },
  { label: "AWS", pattern: /\b(?:aws|amazon web services)\b/i },
  { label: "Git", pattern: /\bgit\b/i },
  { label: "REST APIs", pattern: /\b(?:rest(?:ful)?\s*apis?)\b/i },
  { label: "GraphQL", pattern: /\bgraphql\b/i },
  { label: "Machine Learning", pattern: /\b(?:machine learning)\b/i },
  { label: "Tailwind CSS", pattern: /\b(?:tailwind(?:\s*css)?)\b/i },
];

export function canonicalizeSkillKey(value: string): string {
  const normalized = normalizeSkillName(value)
    .replace(/[^a-z0-9+#.\s-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return "";
  return SKILL_ALIAS_MAP[normalized] ?? normalized;
}

export function extractSkillsFromText(text: string | null | undefined, maxSkills = 15): string[] {
  if (!text || !text.trim()) return [];
  const extracted: string[] = [];
  const seen = new Set<string>();
  for (const { label, pattern } of EXTRACTABLE_SKILLS) {
    if (!pattern.test(text)) continue;
    const key = canonicalizeSkillKey(label);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    extracted.push(label);
    if (extracted.length >= maxSkills) break;
  }
  return extracted;
}
