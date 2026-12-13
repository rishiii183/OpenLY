import assert from "node:assert/strict";
import test from "node:test";
import { getCached, setCached } from "../lib/cache";
import {
  buildLanguageSummary,
  buildWeeklyActivity,
  GitHubApiError,
  parseRepoSlug,
} from "../lib/github";
import {
  buildHeuristicBrief,
  scoreReadiness,
  type RawGithubIssue,
} from "../lib/readiness";

test("parseRepoSlug handles URLs, slugs, and rejects invalid inputs", () => {
  assert.deepEqual(parseRepoSlug("https://github.com/supabase/supabase/"), {
    owner: "supabase",
    name: "supabase",
    slug: "supabase/supabase",
  });
  assert.deepEqual(parseRepoSlug("github.com/zulip/zulip.git"), {
    owner: "zulip",
    name: "zulip",
    slug: "zulip/zulip",
  });
  assert.deepEqual(parseRepoSlug("vercel/next.js/issues"), {
    owner: "vercel",
    name: "next.js",
    slug: "vercel/next.js",
  });
  assert.throws(() => parseRepoSlug("not-a-repo"), GitHubApiError);
});

test("buildLanguageSummary computes percentages and approximate LOC", () => {
  const result = buildLanguageSummary({
    TypeScript: 3600,
    Python: 1600,
  });
  assert.equal(result.estimatedLoc, 150);
  assert.equal(result.languages[0].name, "TypeScript");
  assert.equal(result.languages[0].pct, 69);
  assert.equal(result.languages[1].name, "Python");
  assert.equal(result.languages[1].pct, 31);
});

test("buildWeeklyActivity excludes pull requests and buckets opened/closed issues", () => {
  const now = Date.parse("2026-12-13T00:00:00Z");
  const recent = new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString();
  const raw: Array<RawGithubIssue & { closed_at?: string | null }> = [
    {
      id: 1,
      number: 101,
      title: "Real issue",
      body: "Details",
      html_url: "https://github.com/a/b/issues/101",
      comments: 2,
      created_at: recent,
      updated_at: recent,
      closed_at: recent,
      assignee: null,
      labels: [],
    },
    {
      id: 2,
      number: 102,
      title: "PR disguised as issue",
      body: "Details",
      html_url: "https://github.com/a/b/pull/102",
      comments: 0,
      created_at: recent,
      updated_at: recent,
      assignee: null,
      labels: [],
      pull_request: { url: "https://api.github.com/repos/a/b/pulls/102" },
    },
  ];

  const { activity, activitySeries } = buildWeeklyActivity(raw, now);
  assert.equal(activity.length, 12);
  assert.equal(activity[11], 1);
  assert.equal(activitySeries[11].opened, 1);
  assert.equal(activitySeries[11].closed, 1);
});

test("scoreReadiness ranks detailed recent good-first-issue higher than vague blocked issue", () => {
  const now = Date.parse("2026-12-13T00:00:00Z");
  const recent = new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString();
  const old = new Date(now - 260 * 24 * 60 * 60 * 1000).toISOString();

  const clearIssue: RawGithubIssue = {
    id: 1,
    number: 10,
    title: "Fix broken aria-label on quiz result banner",
    body: [
      "## Summary",
      "Expected screen readers to announce the quiz score.",
      "Steps to reproduce:",
      "1. Complete quiz in Chrome on macOS.",
      "```ts\nTypeError: missing live region\n```",
      "- [ ] Add aria-live polite",
    ].join("\n"),
    html_url: "https://github.com/a/b/issues/10",
    comments: 3,
    created_at: recent,
    updated_at: recent,
    assignee: null,
    labels: [{ name: "good first issue" }, { name: "bug" }],
  };

  const vagueIssue: RawGithubIssue = {
    id: 2,
    number: 11,
    title: "Broken",
    body: "Doesn't work",
    html_url: "https://github.com/a/b/issues/11",
    comments: 42,
    created_at: old,
    updated_at: old,
    assignee: { login: "someone" },
    labels: [{ name: "awaiting details" }, { name: "blocked" }],
  };

  const goodScore = scoreReadiness(clearIssue, now);
  const badScore = scoreReadiness(vagueIssue, now);
  assert.ok(goodScore.readiness > badScore.readiness + 25);
  assert.equal(goodScore.category, "Good first issue");
  assert.equal(goodScore.difficulty, "Beginner");
});

test("buildHeuristicBrief extracts matching repo file paths", () => {
  const raw: RawGithubIssue = {
    id: 3,
    number: 22,
    title: "Upload handler crashes on large images",
    body: "See src/api/upload.ts when validating image size.",
    html_url: "https://github.com/a/b/issues/22",
    comments: 1,
    created_at: "2026-12-10T00:00:00Z",
    updated_at: "2026-12-11T00:00:00Z",
    assignee: null,
    labels: [{ name: "bug" }],
  };
  const brief = buildHeuristicBrief(raw, "a/b", ["README.md", "src/api/upload.ts", "src/utils/image.ts"]);
  assert.ok(brief.investigate.includes("src/api/upload.ts"));
});

test("cache stores and retrieves values before TTL expires", () => {
  const key = `test-key-${Date.now()}`;
  setCached(key, { hello: "openly" }, 60);
  assert.deepEqual(getCached<{ hello: string }>(key), { hello: "openly" });
});
