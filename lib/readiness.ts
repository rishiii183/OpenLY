import type { Difficulty, Issue, IssueCategory, ReadinessFactor } from "./types";

export interface RawGithubIssue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  comments: number;
  created_at: string;
  updated_at: string;
  assignee: unknown | null;
  assignees?: unknown[];
  user?: { login?: string } | null;
  labels: Array<{ name?: string } | string>;
  pull_request?: unknown;
}

function clamp(n: number, min = 15, max = 98): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function extractLabelNames(labels: RawGithubIssue["labels"]): string[] {
  return labels
    .map((l) => (typeof l === "string" ? l : l.name ?? ""))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function classifyCategory(labels: string[], title: string): IssueCategory {
  const lower = labels.map((l) => l.toLowerCase());
  const titleLower = title.toLowerCase();

  if (lower.some((l) => l.includes("good first") || l.includes("first-timers") || l.includes("beginner"))) {
    return "Good first issue";
  }
  if (lower.some((l) => l.includes("doc") || l.includes("readme")) || titleLower.startsWith("docs")) {
    return "Documentation";
  }
  if (lower.some((l) => l.includes("bug") || l.includes("defect") || l.includes("regression"))) {
    return "Bug";
  }
  if (lower.some((l) => l.includes("help wanted") || l.includes("contributions welcome"))) {
    return "Help wanted";
  }
  if (lower.some((l) => l.includes("enhancement") || l.includes("feature") || l.includes("feat"))) {
    return "Enhancement";
  }
  if (titleLower.includes("fix") || titleLower.includes("crash") || titleLower.includes("error")) {
    return "Bug";
  }
  return "Help wanted";
}

export function scoreReadiness(
  raw: RawGithubIssue,
  nowMs = Date.now(),
): {
  readiness: number;
  factors: ReadinessFactor[];
  category: IssueCategory;
  difficulty: Difficulty;
} {
  const labels = extractLabelNames(raw.labels);
  const lowerLabels = labels.map((l) => l.toLowerCase());
  const body = (raw.body ?? "").trim();
  const bodyLower = body.toLowerCase();
  const titleLower = raw.title.toLowerCase();
  const category = classifyCategory(labels, raw.title);

  // 1. Problem clarity (0 - 100)
  let clarity = 42;
  if (body.length >= 120) clarity += 14;
  if (body.length >= 350) clarity += 12;
  if (body.length >= 800) clarity += 6;
  if (/^#{1,4}\s/m.test(body)) clarity += 8;
  if (body.includes("```")) clarity += 8;
  if (/\b(expected|actual|behavior|problem|summary|description|context)\b/i.test(body)) clarity += 8;
  if (raw.title.length >= 18 && raw.title.length <= 110) clarity += 4;
  if (body.length < 40) clarity -= 22;

  // 2. Reproducibility (0 - 100)
  let repro = 45;
  const isDocs = category === "Documentation";
  if (isDocs) {
    repro = body.length >= 80 ? 84 : 66;
    if (/https?:\/\/|\/docs\/|\.md\b/i.test(body)) repro += 8;
  } else {
    if (/\b(steps to reproduce|reproduction|repro|how to reproduce)\b/i.test(bodyLower)) repro += 20;
    if (/\b(version|node|browser|os|environment|chrome|firefox|python|typescript)\b/i.test(bodyLower)) repro += 10;
    if (/```[\s\S]*?(error|exception|typeerror|stack|trace|failed|404|500)/i.test(bodyLower)) repro += 12;
    if (/(codesandbox|stackblitz|github\.com\/.*\/(issues|blob)|minimal)/i.test(bodyLower)) repro += 10;
    if (lowerLabels.some((l) => l.includes("needs repro") || l.includes("cannot reproduce"))) repro -= 26;
    if (body.length < 60) repro -= 16;
  }

  // 3. Scope control (0 - 100)
  let scope = 62;
  const isAssigned = Boolean(raw.assignee) || (raw.assignees?.length ?? 0) > 0;
  if (isAssigned) scope -= 28;
  if (lowerLabels.some((l) => l.includes("good first") || l.includes("easy") || l.includes("starter"))) scope += 18;
  if (isDocs) scope += 14;
  if (lowerLabels.some((l) => l.includes("awaiting") || l.includes("needs info") || l.includes("more info") || l.includes("triage"))) {
    scope -= 22;
  }
  if (lowerLabels.some((l) => l.includes("blocked") || l.includes("epic") || l.includes("rfc") || l.includes("breaking"))) {
    scope -= 24;
  }
  if (raw.comments > 35) scope -= 18;
  else if (raw.comments > 15) scope -= 8;
  else if (raw.comments >= 1 && raw.comments <= 10) scope += 6;
  if (/-\s*\[\s*[x ]?\s*\]/i.test(body)) scope += 8;

  // 4. Maintainer activity (0 - 100)
  const updatedMs = Date.parse(raw.updated_at);
  const ageDays = Number.isFinite(updatedMs) ? Math.max(0, (nowMs - updatedMs) / (1000 * 60 * 60 * 24)) : 180;
  let activity = 48;
  if (ageDays <= 7) activity = 92;
  else if (ageDays <= 21) activity = 84;
  else if (ageDays <= 45) activity = 75;
  else if (ageDays <= 90) activity = 64;
  else if (ageDays <= 180) activity = 50;
  else activity = 34;

  if (raw.comments >= 1 && ageDays <= 60) activity += 4;
  if (lowerLabels.some((l) => l.includes("stale") || l.includes("wontfix"))) activity -= 22;

  const factors: ReadinessFactor[] = [
    { label: "Problem clarity", value: clamp(clarity) },
    { label: "Reproducibility", value: clamp(repro) },
    { label: "Scope control", value: clamp(scope) },
    { label: "Maintainer activity", value: clamp(activity) },
  ];

  const readiness = clamp(
    factors[0].value * 0.28 +
      factors[1].value * 0.24 +
      factors[2].value * 0.28 +
      factors[3].value * 0.2,
    20,
    98,
  );

  let difficulty: Difficulty = "Intermediate";
  if (
    isDocs ||
    lowerLabels.some((l) => l.includes("good first") || l.includes("easy") || l.includes("beginner")) ||
    (readiness >= 82 && factors[2].value >= 75)
  ) {
    difficulty = "Beginner";
  } else if (
    lowerLabels.some((l) => l.includes("hard") || l.includes("complex") || l.includes("architecture") || l.includes("breaking")) ||
    titleLower.includes("refactor") ||
    factors[2].value < 55
  ) {
    difficulty = "Advanced";
  }

  return { readiness, factors, category, difficulty };
}

export function cleanMarkdownExcerpt(markdown: string, maxLen = 280): string {
  const withoutChecklists = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/^\s*[-*]?\s*\[[ xX]\]\s+.*$/gm, " ")
    .replace(/^\s*#{1,6}\s*(before submitting|checklist|self-check|pre-flight).*$/gim, " ")
    .replace(/\[[ xX]\]/g, " ");

  const plain = withoutChecklists
    .replace(/!\[.*?\]\(.*?\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!plain) return "";
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen - 1).trimEnd()}…`;
}

export function extractFileHintsFromText(text: string, repoFiles: string[]): string[] {
  const hints = new Set<string>();
  const pathMatches = text.match(/[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)+(?:\.[a-zA-Z0-9]+)?/g) ?? [];
  for (const match of pathMatches) {
    const normalized = match.replace(/^\/+/, "");
    const found = repoFiles.find((f) => f === normalized || f.endsWith(`/${normalized}`) || f.includes(normalized));
    if (found) hints.add(found);
    if (hints.size >= 4) break;
  }

  if (hints.size < 3 && repoFiles.length > 0) {
    const tokens = text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !["this", "that", "with", "from", "when", "have", "issue", "error"].includes(t));
    for (const token of tokens) {
      const match = repoFiles.find((f) => f.toLowerCase().includes(token));
      if (match) hints.add(match);
      if (hints.size >= 4) break;
    }
  }

  return [...hints];
}

export function buildHeuristicBrief(
  raw: RawGithubIssue,
  repoSlug: string,
  repoFiles: string[],
): Pick<Issue, "problem" | "task" | "investigate" | "success" | "evidence"> {
  const body = (raw.body ?? "").trim();
  const excerpt = cleanMarkdownExcerpt(body, 260);
  const hints = extractFileHintsFromText(`${raw.title}\n${body}`, repoFiles);

  const problem = excerpt
    ? excerpt
    : `Issue #${raw.number} ("${raw.title}") is open in ${repoSlug} without a detailed body description.`;

  const category = classifyCategory(extractLabelNames(raw.labels), raw.title);
  const task =
    category === "Documentation"
      ? `Review and update the affected documentation page or text to resolve "${raw.title}".`
      : category === "Bug"
        ? `Reproduce the reported behavior for "${raw.title}", isolate the root cause, and add a regression test.`
        : `Implement a clean, scoped change addressing "${raw.title}" following the repository's existing patterns.`;

  const investigate =
    hints.length > 0
      ? hints
      : [
          `Search ${repoSlug} for keywords from #${raw.number}`,
          "Read CONTRIBUTING.md and existing test setup",
          "Inspect recent PRs touching related modules",
        ];

  const success =
    category === "Documentation"
      ? "The documentation reads accurately with no broken links or unintended technical changes."
      : "The reported scenario works reliably, edge cases are covered, and the existing test suite passes.";

  return {
    problem,
    task,
    investigate,
    success,
    evidence: "Heuristic brief derived from issue metadata, body text, and repository file tree.",
  };
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function buildIssueFromRaw(
  raw: RawGithubIssue,
  repoSlug: string,
  repoFiles: string[] = [],
): Issue {
  const { readiness, factors, category, difficulty } = scoreReadiness(raw);
  const brief = buildHeuristicBrief(raw, repoSlug, repoFiles);
  return {
    id: `${repoSlug.replace("/", "-")}-${raw.number}`,
    number: raw.number,
    title: raw.title,
    labels: extractLabelNames(raw.labels),
    category,
    comments: raw.comments ?? 0,
    updated: formatShortDate(raw.updated_at),
    updatedAt: raw.updated_at,
    createdAt: raw.created_at,
    author: raw.user?.login,
    readiness,
    difficulty,
    url: raw.html_url,
    body: raw.body ?? "",
    problem: brief.problem,
    task: brief.task,
    investigate: brief.investigate,
    success: brief.success,
    factors,
    evidence: brief.evidence,
    aiGenerated: false,
  };
}
