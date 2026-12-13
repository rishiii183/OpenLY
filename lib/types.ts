export type IssueCategory =
  | "Good first issue"
  | "Bug"
  | "Help wanted"
  | "Documentation"
  | "Enhancement";

export type Difficulty = "Beginner" | "Intermediate" | "Advanced";

export type ReadinessFactorLabel =
  | "Problem clarity"
  | "Reproducibility"
  | "Scope control"
  | "Maintainer activity";

export type ReadinessFactor = {
  label: ReadinessFactorLabel;
  value: number;
};

export type IssueComment = {
  id: number;
  author: string;
  authorAssociation?: string;
  createdAt: string;
  body: string;
  url?: string;
};

export type Issue = {
  id: string;
  number: number;
  title: string;
  labels: string[];
  category: IssueCategory;
  comments: number;
  updated: string;
  updatedAt?: string;
  createdAt?: string;
  author?: string;
  readiness: number;
  difficulty: Difficulty;
  url: string;
  body?: string;
  problem: string;
  task: string;
  investigate: string[];
  success: string;
  factors: ReadinessFactor[];
  evidence?: string;
  aiGenerated?: boolean;
  aiProvider?: string;
  linkedPrCount?: number;
};

export type ActivityPoint = {
  label: string;
  rangeLabel?: string;
  opened: number;
  closed: number;
};

export type RepoStats = {
  stars: number;
  forks: number;
  contributorsCount: number;
  commitsCount: number;
  openIssuesCount: number;
  openPrsCount: number;
  estimatedLoc: number;
};

export type Repo = {
  slug: string;
  name: string;
  owner: string;
  description: string;
  url?: string;
  defaultBranch?: string;
  stats: RepoStats;
  languages: { name: string; pct: number; color: string; bytes?: number }[];
  activity: number[];
  activitySeries?: ActivityPoint[];
  issues: Issue[];
  fetchedAt?: string;
  source?: "live" | "cache" | "preset";
  rateLimitRemaining?: number | null;
};

export type ContributionGuidelines = {
  slug: string;
  contributingUrl?: string;
  contributingExcerpt?: string;
  prTemplate?: string;
  scripts: Record<string, string>;
  detectedFiles: string[];
};

export type RepoContributor = {
  login: string;
  avatarUrl: string;
  htmlUrl: string;
  contributions: number;
  type: string;
  location?: string;
  country?: string;
  lat?: number;
  lng?: number;
};

export type ContributorProfileMatch = {
  username: string;
  avatarUrl: string;
  htmlUrl: string;
  publicRepos: number;
  topLanguages: string[];
  overlapLanguages: string[];
  matchSummary: string;
};
