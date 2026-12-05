// Pure roadmap-planning helpers — no Prisma/server-only imports so they
// can be unit-tested directly. roadmap.ts supplies the data.

export type TaskPriority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export interface PlannedGap {
  skillName: string;
  skillId?: string;
  source: string;
  priority: TaskPriority;
  assessmentNeeded?: boolean;
}

export interface PrerequisiteEdge {
  /** Skill that requires the prerequisite (dependent). */
  dependentId: string;
  /** Skill that must be learned first (prerequisite). */
  prerequisiteId: string;
}

export interface ResourceMeta {
  title: string;
  url: string;
  provider?: string | null;
  type?: string | null;
  difficulty?: string | null;
  language?: string | null;
  isFree?: boolean | null;
  source?: string | null;
  verificationStatus?: string | null;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function gapSortKey(gap: PlannedGap) {
  return { rank: PRIORITY_RANK[gap.priority] ?? 0, name: gap.skillName };
}

function compareGaps(a: PlannedGap, b: PlannedGap) {
  const ka = gapSortKey(a);
  const kb = gapSortKey(b);
  if (ka.rank !== kb.rank) return kb.rank - ka.rank;
  return ka.name.localeCompare(kb.name);
}

/**
 * Deterministic topological ordering of gap skills.
 * A skill is emitted only after every prerequisite that is also in the gap
 * set has been emitted. The ready set is always picked by
 * (priority desc, skillName asc) so output is stable for identical input.
 * Skills left in cycles are appended in priority order — never dropped,
 * never looped on.
 */
export function topoOrderGaps<T extends PlannedGap>(
  gaps: T[],
  edges: PrerequisiteEdge[],
): T[] {
  const byId = new Map<string, T>();
  for (const gap of gaps) if (gap.skillId) byId.set(gap.skillId, gap);

  // prereqId -> dependents within the gap set
  const dependentsOf = new Map<string, Set<string>>();
  const inDegree = new Map<string, number>();
  for (const gap of gaps) {
    if (gap.skillId) inDegree.set(gap.skillId, 0);
  }
  for (const edge of edges) {
    const dep = byId.get(edge.dependentId);
    const pre = byId.get(edge.prerequisiteId);
    if (!dep || !pre || dep === pre) continue;
    const set = dependentsOf.get(edge.prerequisiteId) ?? new Set<string>();
    if (!set.has(edge.dependentId)) {
      set.add(edge.dependentId);
      dependentsOf.set(edge.prerequisiteId, set);
      inDegree.set(edge.dependentId, (inDegree.get(edge.dependentId) ?? 0) + 1);
    }
  }

  const emitted = new Set<string>();
  const result: T[] = [];
  const ready = () =>
    gaps
      .filter((g) => g.skillId && !emitted.has(g.skillId) && (inDegree.get(g.skillId) ?? 0) === 0)
      .sort(compareGaps);

  for (;;) {
    const next = ready();
    if (next.length === 0) break;
    const gap = next[0];
    emitted.add(gap.skillId!);
    result.push(gap);
    for (const depId of dependentsOf.get(gap.skillId!) ?? []) {
      inDegree.set(depId, (inDegree.get(depId) ?? 0) - 1);
    }
  }

  // Cycle leftovers (or id-less gaps never entered the graph): append sorted.
  const remaining = gaps.filter((g) => !g.skillId || !emitted.has(g.skillId)).sort(compareGaps);
  return [...result, ...remaining];
}

const VERIFIED = new Set(["VERIFIED", "VERIFIED_EXTERNAL", "VERIFIED_LINKEDIN", "IMPORTED"]);

/** Deterministic resource ranking: verified first, then free, then title. */
export function rankResources<T extends ResourceMeta>(resources: T[]): T[] {
  return [...resources].sort((a, b) => {
    const av = a.verificationStatus && VERIFIED.has(a.verificationStatus.toUpperCase()) ? 1 : 0;
    const bv = b.verificationStatus && VERIFIED.has(b.verificationStatus.toUpperCase()) ? 1 : 0;
    if (av !== bv) return bv - av;
    const af = a.isFree === true ? 1 : 0;
    const bf = b.isFree === true ? 1 : 0;
    if (af !== bf) return bf - af;
    return a.title.localeCompare(b.title);
  });
}

/** One readable line per resource; "free" only when metadata says so. */
export function formatResourceLine(resource: ResourceMeta): string {
  const meta = [
    resource.provider,
    resource.type,
    resource.difficulty,
    resource.language,
    resource.isFree === true ? "free" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const label = meta ? `${resource.title} (${meta})` : resource.title;
  return `- ${label}: ${resource.url}`;
}

/**
 * Stable dedupe keys for existing roadmap tasks.
 * Primary key is (skillId, category) when skillId is known — immune to
 * title wording changes; falls back to normalised title otherwise.
 */
export function existingTaskKeys(
  tasks: { title: string; category?: string | null; skillId?: string | null }[],
): Set<string> {
  const keys = new Set<string>();
  for (const task of tasks) {
    if (task.skillId) keys.add(`skill:${task.skillId}:${task.category ?? ""}`);
    keys.add(`title:${task.title.trim().toLowerCase()}`);
  }
  return keys;
}

export function taskKeyFor(skillId: string | undefined, category: string, title: string): string[] {
  const keys = [`title:${title.trim().toLowerCase()}`];
  if (skillId) keys.push(`skill:${skillId}:${category}`);
  return keys;
}
