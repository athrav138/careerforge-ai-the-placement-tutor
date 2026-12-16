import {
  GitHubApiError,
  GitHubRateLimitError,
  githubRequest,
  paginateGitHub,
  type FetchLike,
} from "@/lib/github-api";

// GitHub API client for fetching profile and repository data.
// HTTP/pagination/rate-limit logic lives in the pure `github-api` module;
// this wrapper adds typed endpoints. Tokens are never logged or returned.

export { GitHubApiError, GitHubRateLimitError };

export interface GitHubProfile {
  id: number;
  login: string;
  name: string | null;
  bio: string | null;
  html_url: string;
  public_repos: number;
  public_gists: number;
  followers: number;
  following: number;
  created_at: string;
  avatar_url: string;
  // Extended fields returned by GET /user (all optional — API may omit them)
  company?: string | null;
  location?: string | null;
  email?: string | null;
  blog?: string | null;
  twitter_username?: string | null;
  type?: string;
}

export interface GitHubOrganization {
  login: string;
  html_url: string;
  avatar_url?: string;
  description?: string | null;
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  clone_url?: string;
  language: string | null;
  stargazers_count: number;
  watchers_count?: number;
  forks_count: number;
  open_issues_count?: number;
  topics: string[];
  visibility: string;
  private?: boolean;
  fork?: boolean;
  archived?: boolean;
  default_branch?: string;
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
  size?: number;
  homepage?: string | null;
  license: { key: string | null; name?: string | null; spdx_id?: string | null } | null;
  owner?: { login: string; type?: string; html_url?: string };
  permissions?: Record<string, boolean>;
}

export interface GitHubLanguages {
  [language: string]: number;
}

export interface GitHubReadmeContent {
  content: string; // base64
  encoding: string;
  html_url?: string;
}

export interface GitHubCommit {
  sha: string;
  commit: { message: string; author?: { name?: string; date?: string } | null };
  html_url: string;
}

export interface GitHubContributor {
  login: string;
  contributions: number;
  avatar_url?: string;
  html_url?: string;
}

export interface GitHubRelease {
  tag_name: string;
  name?: string | null;
  published_at?: string | null;
  html_url: string;
}

export class GitHubClient {
  private accessToken: string;
  private fetchImpl: FetchLike;

  constructor(accessToken: string, fetchImpl: FetchLike = fetch) {
    this.accessToken = accessToken;
    this.fetchImpl = fetchImpl;
  }

  private fetch<T>(endpoint: string): Promise<T> {
    return githubRequest<T>(this.accessToken, endpoint, this.fetchImpl);
  }

  async getProfile(): Promise<GitHubProfile> {
    return this.fetch<GitHubProfile>("/user");
  }

  /** Fetch only public repositories owned by the authenticated GitHub account. */
  async getPublicOwnedRepositories(username: string): Promise<GitHubRepository[]> {
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(username)) {
      throw new Error("Invalid GitHub username.");
    }
    const repos = await paginateGitHub<GitHubRepository>(
      this.accessToken,
      `/users/${encodeURIComponent(username)}/repos?type=owner&sort=updated`,
      this.fetchImpl,
    );
    // Fail closed if provider payloads ever include a repository that is not
    // explicitly public. This policy is enforced independently of UI filters.
    const seen = new Set<number>();
    return repos.filter((repo) => {
      if (repo.visibility !== "public" || repo.private === true) return false;
      if (seen.has(repo.id)) return false;
      seen.add(repo.id);
      return true;
    });
  }

  async getRepository(owner: string, repo: string): Promise<GitHubRepository> {
    return this.fetch<GitHubRepository>(`/repos/${owner}/${repo}`);
  }

  async getRepositoryLanguages(owner: string, repo: string): Promise<GitHubLanguages> {
    try {
      return await this.fetch<GitHubLanguages>(`/repos/${owner}/${repo}/languages`);
    } catch (error) {
      if (error instanceof GitHubApiError && error.status === 404) return {};
      throw error;
    }
  }

  async getRepositoryReadme(owner: string, repo: string): Promise<GitHubReadmeContent | null> {
    try {
      return await this.fetch<GitHubReadmeContent>(`/repos/${owner}/${repo}/readme`);
    } catch (error) {
      if (error instanceof GitHubApiError && error.status === 404) return null;
      throw error;
    }
  }

  async getDependencyManifestTexts(owner: string, repo: string): Promise<string[]> {
    type Entry = { name?: string; type?: string; path?: string };
    const supported = new Set([
      "package.json", "requirements.txt", "pyproject.toml", "cargo.toml", "go.mod",
      "pom.xml", "build.gradle", "build.gradle.kts", "gemfile", "composer.json",
    ]);
    let entries: Entry[];
    try {
      entries = await this.fetch<Entry[]>(`/repos/${owner}/${repo}/contents`);
    } catch (error) {
      if (error instanceof GitHubApiError && error.status === 404) return [];
      throw error;
    }
    if (!Array.isArray(entries)) return [];
    const paths = entries
      .filter((entry) => entry.type === "file" && typeof entry.name === "string" && supported.has(entry.name.toLowerCase()))
      .map((entry) => entry.path ?? entry.name!)
      .slice(0, 10);
    const texts = await Promise.all(paths.map(async (path) => {
      try {
        const content = await this.fetch<GitHubReadmeContent>(`/repos/${owner}/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`);
        return GitHubClient.decodeReadme(content, 50_000);
      } catch (error) {
        if (error instanceof GitHubApiError && error.status === 404) return null;
        throw error;
      }
    }));
    return texts.filter((text): text is string => text !== null);
  }

  async getRecentCommits(owner: string, repo: string, perPage = 10): Promise<GitHubCommit[]> {
    try {
      return await this.fetch<GitHubCommit[]>(`/repos/${owner}/${repo}/commits?per_page=${perPage}`);
    } catch {
      return [];
    }
  }

  async getContributors(owner: string, repo: string, perPage = 10): Promise<GitHubContributor[]> {
    try {
      return await this.fetch<GitHubContributor[]>(`/repos/${owner}/${repo}/contributors?per_page=${perPage}`);
    } catch {
      return [];
    }
  }

  async getReleases(owner: string, repo: string, perPage = 5): Promise<GitHubRelease[]> {
    try {
      return await this.fetch<GitHubRelease[]>(`/repos/${owner}/${repo}/releases?per_page=${perPage}`);
    } catch {
      return [];
    }
  }

  /** Decode a base64 readme payload to text (size-capped). */
  static decodeReadme(readme: GitHubReadmeContent | null, maxChars = 20_000): string | null {
    if (!readme?.content) return null;
    try {
      const text = Buffer.from(readme.content, "base64").toString("utf8");
      return text.length > maxChars ? text.slice(0, maxChars) : text;
    } catch {
      return null;
    }
  }
}

/** Run async work over items with bounded concurrency. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

// Technology detection from repository languages and names
export const TECHNOLOGY_MAP: Record<string, string[]> = {
  javascript: ["JavaScript", "js", "javascript"],
  typescript: ["TypeScript", "ts", "typescript"],
  python: ["Python", "py", "python"],
  java: ["Java", "java"],
  react: ["React", "react", "reactjs", "react-native"],
  "next.js": ["Next.js", "nextjs", "next"],
  "node.js": ["Node.js", "node", "nodejs", "express"],
  sql: ["SQL", "sql", "postgresql", "mysql", "sqlite"],
  postgresql: ["PostgreSQL", "postgres", "postgresql"],
  mysql: ["MySQL", "mysql"],
  mongodb: ["MongoDB", "mongodb", "mongo"],
  docker: ["Docker", "docker"],
  git: ["Git", "git"],
  "machine learning": ["Machine Learning", "ml", "machine-learning", "tensorflow", "pytorch", "scikit-learn"],
  "data analysis": ["Data Analysis", "pandas", "numpy", "data-analysis"],
  "power bi": ["Power BI", "powerbi", "power-bi"],
  "tableau": ["Tableau", "tableau"],
  aws: ["AWS", "amazon-web-services", "aws"],
  "azure": ["Azure", "microsoft-azure", "azure"],
  "google cloud": ["Google Cloud", "gcp", "google-cloud"],
  kubernetes: ["Kubernetes", "k8s", "kubernetes"],
  fastapi: ["FastAPI", "fastapi"],
  django: ["Django", "django"],
  flask: ["Flask", "flask"],
  spring: ["Spring", "spring-boot", "spring"],
  ".net": [".NET", "dotnet", "csharp"],
  go: ["Go", "golang", "go"],
  rust: ["Rust", "rust"],
  swift: ["Swift", "swift"],
  kotlin: ["Kotlin", "kotlin"],
  android: ["Android", "android"],
  ios: ["iOS", "ios"],
  flutter: ["Flutter", "flutter"],
  vue: ["Vue", "vue", "vuejs"],
  angular: ["Angular", "angular"],
  tailwind: ["Tailwind CSS", "tailwind", "tailwindcss"],
  sass: ["Sass", "sass", "scss"],
  graphql: ["GraphQL", "graphql"],
  redis: ["Redis", "redis"],
  elasticsearch: ["Elasticsearch", "elasticsearch"],
  jenkins: ["Jenkins", "jenkins"],
  "ci/cd": ["CI/CD", "cicd", "continuous-integration"],
  testing: ["Testing", "jest", "mocha", "cypress", "testing"],
  terraform: ["Terraform", "terraform"],
  ansible: ["Ansible", "ansible"],
};

export function detectTechnologies(
  languages: GitHubLanguages,
  repoName: string,
  topics: string[]
): string[] {
  return Array.from(detectTechnologyEvidence(languages, repoName, topics).keys());
}

function normalizeTechnologyTerm(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]/g, "");
}

function resolveTechnology(term: string): string | null {
  const normalized = normalizeTechnologyTerm(term);
  for (const [technology, aliases] of Object.entries(TECHNOLOGY_MAP)) {
    if ([technology, ...aliases].some((alias) => normalizeTechnologyTerm(alias) === normalized)) return technology;
  }
  return null;
}

/** Keep extracted skills tied to specific, reviewable repository evidence. */
export function detectTechnologyEvidence(
  languages: GitHubLanguages,
  repoName: string,
  topics: string[],
  readmeTechnologies: string[] = [],
  manifestTechnologies: string[] = [],
): Map<string, string[]> {
  const evidence = new Map<string, Set<string>>();
  const add = (term: string, source: string) => {
    const technology = resolveTechnology(term);
    if (!technology) return;
    const sources = evidence.get(technology) ?? new Set<string>();
    sources.add(source);
    evidence.set(technology, sources);
  };

  for (const [language, bytes] of Object.entries(languages)) {
    if (bytes > 0) add(language, "LANGUAGE_STATISTICS");
  }
  for (const topic of topics) add(topic, "TOPIC");
  for (const part of repoName.split(/[^A-Za-z0-9+#.]+/)) add(part, "REPOSITORY_NAME");
  for (const technology of readmeTechnologies) add(technology, "README");
  for (const technology of manifestTechnologies) add(technology, "DEPENDENCY_MANIFEST");

  return new Map(Array.from(evidence, ([technology, sources]) => [technology, Array.from(sources)]));
}
