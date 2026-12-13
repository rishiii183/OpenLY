import { getCached, getStaleCached, setCached } from "./cache";
import { getConfig } from "./env";
import { resolveLocationToGeo } from "./geo";
import { buildIssueFromRaw, type RawGithubIssue } from "./readiness";
import type {
  ActivityPoint,
  ContributionGuidelines,
  ContributorProfileMatch,
  Issue,
  IssueComment,
  Repo,
  RepoContributor,
} from "./types";

export class GitHubApiError extends Error {
  status: number;
  rateLimitRemaining: number | null;
  resetAt: string | null;

  constructor(
    message: string,
    status: number,
    rateLimitRemaining: number | null = null,
    resetAt: string | null = null,
  ) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
    this.rateLimitRemaining = rateLimitRemaining;
    this.resetAt = resetAt;
  }
}

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572a5",
  Go: "#00add8",
  Rust: "#dea584",
  Java: "#b07219",
  PHP: "#4f5d95",
  Ruby: "#701516",
  "C++": "#f34b7d",
  C: "#555555",
  "C#": "#178600",
  Dart: "#00b4ab",
  Swift: "#f05138",
  Kotlin: "#a97bff",
  CSS: "#563d7c",
  HTML: "#e34c26",
  Shell: "#89e051",
  PLpgSQL: "#336791",
  SCSS: "#c6538c",
  Vue: "#41b883",
  Svelte: "#ff3e00",
};

const BYTES_PER_LINE: Record<string, number> = {
  TypeScript: 36,
  JavaScript: 35,
  Python: 32,
  Go: 28,
  Rust: 34,
  Java: 40,
  PHP: 36,
  "C++": 34,
  C: 32,
  CSS: 28,
  HTML: 44,
};

export function parseRepoSlug(input: string): { owner: string; name: string; slug: string } {
  let cleaned = input.trim();
  cleaned = cleaned.replace(/^https?:\/\/(www\.)?github\.com\//i, "");
  cleaned = cleaned.replace(/^github\.com\//i, "");
  cleaned = cleaned.replace(/^\/+|\/+$/g, "");
  cleaned = cleaned.replace(/\.git$/i, "");

  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) {
    throw new GitHubApiError("Enter a valid GitHub repository like owner/repository or https://github.com/owner/repository.", 400);
  }

  const owner = parts[0];
  const name = parts[1];
  const validPart = /^[A-Za-z0-9_.-]+$/;
  if (!validPart.test(owner) || !validPart.test(name)) {
    throw new GitHubApiError(`Invalid GitHub repository slug: "${owner}/${name}".`, 400);
  }

  return { owner, name, slug: `${owner}/${name}` };
}

interface GhResponse<T> {
  data: T;
  headers: Headers;
  rateLimitRemaining: number | null;
}

async function ghFetch<T>(apiPath: string): Promise<GhResponse<T>> {
  const { githubToken } = getConfig();
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "OpenLY-Contribution-Platform",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (githubToken) {
    headers.Authorization = `Bearer ${githubToken}`;
  }

  const url = apiPath.startsWith("http") ? apiPath : `https://api.github.com${apiPath}`;
  const res = await fetch(url, { headers, cache: "no-store" });

  const remainingHeader = res.headers.get("x-ratelimit-remaining");
  const rateLimitRemaining = remainingHeader !== null ? Number(remainingHeader) : null;
  const resetHeader = res.headers.get("x-ratelimit-reset");
  const resetAt = resetHeader ? new Date(Number(resetHeader) * 1000).toISOString() : null;

  if (!res.ok) {
    let message = `GitHub API error (${res.status})`;
    try {
      const errJson = (await res.json()) as { message?: string };
      if (errJson?.message) message = errJson.message;
    } catch {
      // keep default message
    }
    if (res.status === 403 && rateLimitRemaining === 0) {
      message = githubToken
        ? `GitHub API rate limit reached. Resets at ${resetAt ?? "soon"}.`
        : "GitHub unauthenticated API rate limit reached (60 req/hr). Add GITHUB_TOKEN in .env.local for 5,000 req/hr.";
    } else if (res.status === 404) {
      message = "Repository or resource not found on GitHub (or it is private).";
    }
    throw new GitHubApiError(message, res.status, rateLimitRemaining, resetAt);
  }

  const data = (await res.json()) as T;
  return { data, headers: res.headers, rateLimitRemaining };
}

function parseLastPageFromLinkHeader(linkHeader: string | null): number | null {
  if (!linkHeader) return null;
  const match = linkHeader.match(/[?&]page=(\d+)>;\s*rel="last"/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

async function fetchTotalCountViaLinkHeader(apiPath: string): Promise<number> {
  try {
    const sep = apiPath.includes("?") ? "&" : "?";
    const res = await ghFetch<unknown[]>(`${apiPath}${sep}per_page=1`);
    const last = parseLastPageFromLinkHeader(res.headers.get("link"));
    if (last !== null) return last;
    return Array.isArray(res.data) ? res.data.length : 0;
  } catch {
    return 0;
  }
}

export function buildLanguageSummary(bytesMap: Record<string, number>): {
  languages: Repo["languages"];
  estimatedLoc: number;
} {
  const entries = Object.entries(bytesMap).filter(([, bytes]) => bytes > 0);
  const totalBytes = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (totalBytes === 0) {
    return {
      languages: [{ name: "Other", pct: 100, color: "#64748b", bytes: 0 }],
      estimatedLoc: 0,
    };
  }

  let estimatedLoc = 0;
  for (const [lang, bytes] of entries) {
    const bpl = BYTES_PER_LINE[lang] ?? 36;
    estimatedLoc += Math.round(bytes / bpl);
  }

  const sorted = [...entries].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 4);
  const restBytes = sorted.slice(4).reduce((sum, [, b]) => sum + b, 0);

  const languages = top.map(([name, bytes]) => ({
    name,
    pct: Math.max(1, Math.round((bytes / totalBytes) * 100)),
    color: LANGUAGE_COLORS[name] ?? "#64748b",
    bytes,
  }));

  if (restBytes > 0) {
    const restPct = Math.max(1, 100 - languages.reduce((s, l) => s + l.pct, 0));
    languages.push({
      name: "Other",
      pct: restPct,
      color: "#5b6b72",
      bytes: restBytes,
    });
  }

  return { languages, estimatedLoc };
}

export function buildWeeklyActivity(
  rawItems: RawGithubIssue[],
  nowMs = Date.now(),
): { activity: number[]; activitySeries: ActivityPoint[] } {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const startMs = nowMs - 12 * weekMs;

  const buckets: ActivityPoint[] = Array.from({ length: 12 }, (_, idx) => {
    const bucketStart = new Date(startMs + idx * weekMs);
    const bucketEnd = new Date(startMs + (idx + 1) * weekMs);
    const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return {
      label: fmt(bucketEnd),
      rangeLabel: `${fmt(bucketStart)} – ${fmt(bucketEnd)}`,
      opened: 0,
      closed: 0,
    };
  });

  const seenIds = new Set<number>();
  for (const item of rawItems) {
    if (item.pull_request) continue;
    if (typeof item.id === "number") {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
    }
    const createdMs = Date.parse(item.created_at);
    if (Number.isFinite(createdMs) && createdMs >= startMs && createdMs <= nowMs) {
      const idx = Math.min(11, Math.max(0, Math.floor((createdMs - startMs) / weekMs)));
      buckets[idx].opened += 1;
    }
    const closedAt = (item as RawGithubIssue & { closed_at?: string | null }).closed_at;
    if (closedAt) {
      const closedMs = Date.parse(closedAt);
      if (Number.isFinite(closedMs) && closedMs >= startMs && closedMs <= nowMs) {
        const idx = Math.min(11, Math.max(0, Math.floor((closedMs - startMs) / weekMs)));
        buckets[idx].closed += 1;
      }
    }
  }

  return {
    activity: buckets.map((b) => b.opened),
    activitySeries: buckets,
  };
}

async function fetchRecentActivityIssues(
  owner: string,
  name: string,
  sinceIso: string,
): Promise<RawGithubIssue[]> {
  try {
    const { githubToken } = getConfig();
    const base = `/repos/${owner}/${name}/issues?state=all&since=${encodeURIComponent(sinceIso)}&sort=updated&direction=desc&per_page=100`;
    const page1 = await ghFetch<RawGithubIssue[]>(`${base}&page=1`);
    const items: RawGithubIssue[] = [...(page1.data ?? [])];

    if (items.length === 100) {
      const extraPages = githubToken ? [2, 3, 4] : [2, 3];
      const extra = await Promise.all(
        extraPages.map((p) =>
          ghFetch<RawGithubIssue[]>(`${base}&page=${p}`)
            .then((r) => r.data ?? [])
            .catch(() => [] as RawGithubIssue[]),
        ),
      );
      for (const batch of extra) {
        items.push(...batch);
      }
    }

    return items;
  } catch {
    return [];
  }
}

export async function fetchRepoTree(owner: string, name: string, defaultBranch: string): Promise<string[]> {
  const cacheKey = `tree:${owner}/${name}:${defaultBranch}`;
  const cached = getCached<string[]>(cacheKey);
  if (cached) return cached;

  try {
    const res = await ghFetch<{ tree?: Array<{ path: string; type: string }> }>(
      `/repos/${owner}/${name}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    );
    const paths = (res.data.tree ?? [])
      .filter((entry) => entry.type === "blob")
      .map((entry) => entry.path)
      .slice(0, 2500);
    setCached(cacheKey, paths, 1800);
    return paths;
  } catch {
    return [];
  }
}

export async function analyzeGithubRepository(input: string, forceRefresh = false): Promise<Repo> {
  const { owner, name, slug } = parseRepoSlug(input);
  const cacheKey = `repo:${slug.toLowerCase()}`;

  if (!forceRefresh) {
    const cached = getCached<Repo>(cacheKey);
    if (cached) {
      return { ...cached, source: "cache" };
    }
  }

  const sinceIso = new Date(Date.now() - 84 * 24 * 60 * 60 * 1000).toISOString();

  let repoRes: GhResponse<{
    name: string;
    owner: { login: string };
    description: string | null;
    html_url: string;
    default_branch: string;
    stargazers_count: number;
    forks_count: number;
    open_issues_count: number;
  }>;

  try {
    repoRes = await ghFetch(`/repos/${owner}/${name}`);
  } catch (err) {
    if (err instanceof GitHubApiError && err.status === 403 && err.rateLimitRemaining === 0) {
      const stale = getStaleCached<Repo>(cacheKey);
      if (stale) {
        return { ...stale, source: "cache" };
      }
    }
    throw err;
  }

  const repoMeta = repoRes.data;
  const defaultBranch = repoMeta.default_branch || "main";

  const [
    languagesRes,
    openPrsRes,
    contributorsCount,
    commitsCount,
    openIssuesRes,
    recentActivityRes,
    repoFiles,
  ] = await Promise.all([
    ghFetch<Record<string, number>>(`/repos/${owner}/${name}/languages`).catch(() => ({
      data: {} as Record<string, number>,
      rateLimitRemaining: null,
    })),
    ghFetch<{ total_count: number }>(
      `/search/issues?q=${encodeURIComponent(`repo:${slug} is:pr is:open`)}&per_page=1`,
    ).catch(() => ({ data: { total_count: 0 }, rateLimitRemaining: null })),
    fetchTotalCountViaLinkHeader(`/repos/${owner}/${name}/contributors?anon=true`),
    fetchTotalCountViaLinkHeader(`/repos/${owner}/${name}/commits?sha=${encodeURIComponent(defaultBranch)}`),
    ghFetch<RawGithubIssue[]>(
      `/repos/${owner}/${name}/issues?state=open&assignee=none&sort=updated&direction=desc&per_page=80`,
    ),
    fetchRecentActivityIssues(owner, name, sinceIso),
    fetchRepoTree(owner, name, defaultBranch),
  ]);

  let rawIssues = (openIssuesRes.data ?? []).filter((item) => !item.pull_request);
  if (rawIssues.length === 0) {
    const fallbackIssues = await ghFetch<RawGithubIssue[]>(
      `/repos/${owner}/${name}/issues?state=open&sort=updated&direction=desc&per_page=60`,
    ).catch(() => ({ data: [] as RawGithubIssue[] }));
    rawIssues = (fallbackIssues.data ?? []).filter((item) => !item.pull_request);
  }

  const issues: Issue[] = rawIssues
    .slice(0, 50)
    .map((raw) => buildIssueFromRaw(raw, slug, repoFiles))
    .sort((a, b) => b.readiness - a.readiness);

  const openPrsCount = openPrsRes.data.total_count ?? 0;
  const openIssuesCount = Math.max(0, (repoMeta.open_issues_count ?? 0) - openPrsCount);
  const { languages, estimatedLoc } = buildLanguageSummary(languagesRes.data ?? {});
  const { activity, activitySeries } = buildWeeklyActivity(recentActivityRes ?? []);

  const repo: Repo = {
    slug,
    name: repoMeta.name,
    owner: repoMeta.owner.login,
    description: repoMeta.description || "No description provided on GitHub.",
    url: repoMeta.html_url,
    defaultBranch,
    stats: {
      stars: repoMeta.stargazers_count ?? 0,
      forks: repoMeta.forks_count ?? 0,
      contributorsCount,
      commitsCount,
      openIssuesCount,
      openPrsCount,
      estimatedLoc,
    },
    languages,
    activity,
    activitySeries,
    issues,
    fetchedAt: new Date().toISOString(),
    source: "live",
    rateLimitRemaining: openIssuesRes.rateLimitRemaining ?? repoRes.rateLimitRemaining,
  };

  setCached(cacheKey, repo);
  return repo;
}

export async function fetchIssueDetails(
  slugInput: string,
  issueNumber: number,
): Promise<{
  issue: RawGithubIssue;
  comments: IssueComment[];
  linkedPrCount: number;
  repoFiles: string[];
}> {
  const { owner, name, slug } = parseRepoSlug(slugInput);
  const cacheKey = `issue-detail:${slug.toLowerCase()}#${issueNumber}`;
  const cached = getCached<{
    issue: RawGithubIssue;
    comments: IssueComment[];
    linkedPrCount: number;
    repoFiles: string[];
  }>(cacheKey);
  if (cached) return cached;

  const [issueRes, commentsRes, timelineRes, repoMeta] = await Promise.all([
    ghFetch<RawGithubIssue>(`/repos/${owner}/${name}/issues/${issueNumber}`),
    ghFetch<
      Array<{
        id: number;
        user?: { login?: string } | null;
        author_association?: string;
        created_at: string;
        body?: string;
        html_url?: string;
      }>
    >(`/repos/${owner}/${name}/issues/${issueNumber}/comments?per_page=30`).catch(() => ({
      data: [],
    })),
    ghFetch<Array<{ event?: string; source?: { issue?: { pull_request?: unknown; state?: string } } }>>(
      `/repos/${owner}/${name}/issues/${issueNumber}/timeline?per_page=40`,
    ).catch(() => ({ data: [] })),
    ghFetch<{ default_branch?: string }>(`/repos/${owner}/${name}`).catch(() => ({
      data: { default_branch: "main" },
    })),
  ]);

  const repoFiles = await fetchRepoTree(owner, name, repoMeta.data.default_branch || "main");

  const comments: IssueComment[] = (commentsRes.data ?? []).map((c) => ({
    id: c.id,
    author: c.user?.login ?? "unknown",
    authorAssociation: c.author_association,
    createdAt: c.created_at,
    body: c.body ?? "",
    url: c.html_url,
  }));

  const linkedPrCount = (timelineRes.data ?? []).filter(
    (ev) => ev.event === "cross-referenced" && Boolean(ev.source?.issue?.pull_request),
  ).length;

  const result = {
    issue: issueRes.data,
    comments,
    linkedPrCount,
    repoFiles,
  };

  setCached(cacheKey, result, 600);
  return result;
}

async function fetchRawFile(owner: string, name: string, filePath: string): Promise<string | null> {
  try {
    const res = await ghFetch<{ content?: string; encoding?: string }>(
      `/repos/${owner}/${name}/contents/${encodeURIComponent(filePath)}`,
    );
    if (res.data.content && res.data.encoding === "base64") {
      return Buffer.from(res.data.content, "base64").toString("utf8");
    }
    return null;
  } catch {
    return null;
  }
}

export async function fetchContributionGuidelines(slugInput: string): Promise<ContributionGuidelines> {
  const { owner, name, slug } = parseRepoSlug(slugInput);
  const cacheKey = `guidelines:${slug.toLowerCase()}`;
  const cached = getCached<ContributionGuidelines>(cacheKey);
  if (cached) return cached;

  const repoMeta = await ghFetch<{ default_branch?: string }>(`/repos/${owner}/${name}`).catch(() => ({
    data: { default_branch: "main" },
  }));
  const defaultBranch = repoMeta.data.default_branch || "main";
  const files = await fetchRepoTree(owner, name, defaultBranch);

  const findFile = (candidates: string[]) =>
    candidates.find((c) => files.some((f) => f.toLowerCase() === c.toLowerCase())) ??
    files.find((f) => candidates.some((c) => f.toLowerCase().endsWith(`/${c.toLowerCase()}`)));

  const contributingPath = findFile(["CONTRIBUTING.md", ".github/CONTRIBUTING.md"]);
  const prTemplatePath = findFile([
    ".github/PULL_REQUEST_TEMPLATE.md",
    "PULL_REQUEST_TEMPLATE.md",
  ]);
  const packageJsonPath = files.find((f) => f === "package.json");

  const [contributingRaw, prTemplateRaw, packageJsonRaw] = await Promise.all([
    contributingPath ? fetchRawFile(owner, name, contributingPath) : Promise.resolve(null),
    prTemplatePath ? fetchRawFile(owner, name, prTemplatePath) : Promise.resolve(null),
    packageJsonPath ? fetchRawFile(owner, name, packageJsonPath) : Promise.resolve(null),
  ]);

  let scripts: Record<string, string> = {};
  if (packageJsonRaw) {
    try {
      const pkg = JSON.parse(packageJsonRaw) as { scripts?: Record<string, string> };
      if (pkg.scripts) scripts = pkg.scripts;
    } catch {
      // ignore malformed package.json
    }
  }

  const detectedFiles = [contributingPath, prTemplatePath, packageJsonPath].filter(
    (x): x is string => Boolean(x),
  );

  const guidelines: ContributionGuidelines = {
    slug,
    contributingUrl: contributingPath
      ? `https://github.com/${slug}/blob/${defaultBranch}/${contributingPath}`
      : undefined,
    contributingExcerpt: contributingRaw ? contributingRaw.slice(0, 3500) : undefined,
    prTemplate: prTemplateRaw ? prTemplateRaw.slice(0, 1500) : undefined,
    scripts,
    detectedFiles,
  };

  setCached(cacheKey, guidelines, 1800);
  return guidelines;
}

export async function searchRepoCode(
  slugInput: string,
  query: string,
): Promise<{
  slug: string;
  query: string;
  matchingPaths: string[];
  codeMatches: Array<{ path: string; htmlUrl: string }>;
}> {
  const { owner, name, slug } = parseRepoSlug(slugInput);
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const repoMeta = await ghFetch<{ default_branch?: string }>(`/repos/${owner}/${name}`).catch(() => ({
    data: { default_branch: "main" },
  }));
  const files = await fetchRepoTree(owner, name, repoMeta.data.default_branch || "main");
  const matchingPaths = files
    .filter((p) => {
      const lower = p.toLowerCase();
      return terms.some((t) => lower.includes(t));
    })
    .slice(0, 20);

  let codeMatches: Array<{ path: string; htmlUrl: string }> = [];
  try {
    const res = await ghFetch<{
      items?: Array<{ path: string; html_url: string }>;
    }>(`/search/code?q=${encodeURIComponent(`${query} repo:${slug}`)}&per_page=10`);
    codeMatches = (res.data.items ?? []).map((item) => ({
      path: item.path,
      htmlUrl: item.html_url,
    }));
  } catch {
    // GitHub code search requires auth for unauthenticated requests; path matching still works cleanly.
  }

  return { slug, query, matchingPaths, codeMatches };
}

export async function checkGithubRateLimit(): Promise<{
  authenticated: boolean;
  remaining: number | null;
  limit: number | null;
  resetAt: string | null;
}> {
  const { githubToken } = getConfig();
  try {
    const res = await ghFetch<{
      rate: { limit: number; remaining: number; reset: number };
    }>("/rate_limit");
    return {
      authenticated: Boolean(githubToken),
      remaining: res.data.rate.remaining,
      limit: res.data.rate.limit,
      resetAt: new Date(res.data.rate.reset * 1000).toISOString(),
    };
  } catch {
    return {
      authenticated: Boolean(githubToken),
      remaining: null,
      limit: null,
      resetAt: null,
    };
  }
}

export async function fetchRepoContributors(
  slugInput: string,
  limit = 18,
): Promise<RepoContributor[]> {
  const { owner, name, slug } = parseRepoSlug(slugInput);
  const cacheKey = `contributors:v3:${slug.toLowerCase()}:${limit}`;
  const cached = getCached<RepoContributor[]>(cacheKey);
  if (cached) return cached;

  const res = await ghFetch<
    Array<{
      login?: string;
      avatar_url?: string;
      html_url?: string;
      contributions?: number;
      type?: string;
    }>
  >(`/repos/${owner}/${name}/contributors?per_page=${limit}`);

  const baseContributors: RepoContributor[] = (res.data ?? [])
    .filter((c) => Boolean(c.login))
    .map((c) => ({
      login: c.login ?? "unknown",
      avatarUrl: c.avatar_url ?? "",
      htmlUrl: c.html_url ?? `https://github.com/${c.login ?? ""}`,
      contributions: c.contributions ?? 0,
      type: c.type ?? "User",
    }));

  const { githubToken } = getConfig();
  const canEnrich =
    Boolean(githubToken) || res.rateLimitRemaining === null || res.rateLimitRemaining > 2;
  const maxEnrich = githubToken ? limit : 6;

  if (canEnrich) {
    const humanTargets = baseContributors
      .filter((c) => c.type === "User" && !c.login.includes("[bot]"))
      .slice(0, maxEnrich);

    await Promise.all(
      humanTargets.map(async (c) => {
        const userKey = `user-geo:${c.login.toLowerCase()}`;
        let location = getCached<string>(userKey);
        if (location === null) {
          try {
            const u = await ghFetch<{ location?: string | null }>(`/users/${encodeURIComponent(c.login)}`);
            location = u.data.location?.trim() || "";
            setCached(userKey, location, 86400);
          } catch {
            location = "";
          }
        }
        if (location) {
          c.location = location;
          const geo = resolveLocationToGeo(location);
          if (geo) {
            c.country = geo.country;
            c.lat = geo.lat;
            c.lng = geo.lng;
          }
        }
      }),
    );
  }

  setCached(cacheKey, baseContributors, 1800);
  return baseContributors;
}

export async function matchGithubContributor(
  usernameInput: string,
  repoLanguages: string[],
): Promise<ContributorProfileMatch> {
  const username = usernameInput.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?github\.com\//i, "").split("/")[0];
  if (!username || !/^[A-Za-z0-9-]+$/.test(username)) {
    throw new GitHubApiError("Enter a valid GitHub username (e.g. torvalds or gaearon).", 400);
  }

  const cacheKey = `user-profile:${username.toLowerCase()}`;
  const cachedProfile = getCached<{
    username: string;
    avatarUrl: string;
    htmlUrl: string;
    publicRepos: number;
    topLanguages: string[];
  }>(cacheKey);

  let base = cachedProfile;
  if (!base) {
    const [userRes, reposRes] = await Promise.all([
      ghFetch<{
        login: string;
        avatar_url: string;
        html_url: string;
        public_repos: number;
      }>(`/users/${encodeURIComponent(username)}`),
      ghFetch<Array<{ language: string | null; fork: boolean }>>(
        `/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=30`,
      ).catch(() => ({ data: [] as Array<{ language: string | null; fork: boolean }> })),
    ]);

    const langCounts = new Map<string, number>();
    for (const r of reposRes.data ?? []) {
      if (r.language) {
        langCounts.set(r.language, (langCounts.get(r.language) ?? 0) + (r.fork ? 1 : 2));
      }
    }
    const topLanguages = [...langCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([lang]) => lang);

    base = {
      username: userRes.data.login,
      avatarUrl: userRes.data.avatar_url,
      htmlUrl: userRes.data.html_url,
      publicRepos: userRes.data.public_repos ?? 0,
      topLanguages,
    };
    setCached(cacheKey, base, 900);
  }

  const repoLower = repoLanguages.map((l) => l.toLowerCase());
  const overlapLanguages = base.topLanguages.filter((l) => repoLower.includes(l.toLowerCase()));
  const matchSummary =
    overlapLanguages.length > 0
      ? `Strong stack fit: you actively ship ${overlapLanguages.join(", ")}, which powers this repository.`
      : base.topLanguages.length > 0
        ? `Your recent repos focus on ${base.topLanguages.slice(0, 3).join(", ")}. Look for Documentation or Beginner issues here to ramp up.`
        : "No dominant public repo languages detected yet — Beginner and Documentation issues are a great starting point.";

  return {
    ...base,
    overlapLanguages,
    matchSummary,
  };
}
