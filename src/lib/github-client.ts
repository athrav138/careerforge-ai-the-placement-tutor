import "server-only";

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

  async getOrganizations(): Promise<GitHubOrganization[]> {
    return paginateGitHub<GitHubOrganization>(this.accessToken, "/user/orgs", this.fetchImpl);
  }

  /**
   * Fetch EVERY repository visible to the token: owned, collaborator, and
   * organization-member repos, public and private (when the `repo` scope was
   * granted). Paginates until GitHub stops returning full pages; throws on
   * any failed page so callers never mistake a partial listing for complete.
   */
  async getAllRepositories(): Promise<GitHubRepository[]> {
    const repos = await paginateGitHub<GitHubRepository>(
      this.accessToken,
      "/user/repos?visibility=all&affiliation=owner,collaborator,organization_member&sort=updated",
      this.fetchImpl,
    );
    // The same repo can appear under multiple affiliations — dedupe by id.
    const seen = new Set<number>();
    return repos.filter((repo) => {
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
    } catch {
      return {};
    }
  }

  async getRepositoryReadme(owner: string, repo: string): Promise<GitHubReadmeContent | null> {
    try {
      return await this.fetch<GitHubReadmeContent>(`/repos/${owner}/${repo}/readme`);
    } catch {
      return null;
    }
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
  const detected = new Set<string>();

  // Check languages
  for (const [lang, bytes] of Object.entries(languages)) {
    for (const [tech, keywords] of Object.entries(TECHNOLOGY_MAP)) {
      if (keywords.some(k => lang.toLowerCase().includes(k.toLowerCase()))) {
        detected.add(tech);
      }
    }
  }

  // Check repository name
  for (const [tech, keywords] of Object.entries(TECHNOLOGY_MAP)) {
    if (keywords.some(k => repoName.toLowerCase().includes(k.toLowerCase()))) {
      detected.add(tech);
    }
  }

  // Check topics
  for (const topic of topics) {
    for (const [tech, keywords] of Object.entries(TECHNOLOGY_MAP)) {
      if (keywords.some(k => topic.toLowerCase().includes(k.toLowerCase()))) {
        detected.add(tech);
      }
    }
  }

  return Array.from(detected);
}
