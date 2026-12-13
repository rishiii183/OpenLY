import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { generateIssueBrief } from "./ai";
import {
  analyzeGithubRepository,
  fetchContributionGuidelines,
  fetchIssueDetails,
  parseRepoSlug,
  searchRepoCode,
} from "./github";

function toJsonText(payload: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

function toToolError(err: unknown) {
  const message = err instanceof Error ? err.message : "Unexpected OpenLY MCP error.";
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

export function createOpenlyMcpServer(): McpServer {
  const server = new McpServer({
    name: "openly-mcp",
    version: "0.1.0",
  });

  server.registerTool(
    "get_repository_summary",
    {
      title: "Get Repository Summary",
      description:
        "Analyze a public GitHub repository and return its metrics (stars, forks, contributors, commits, open issues, open PRs, estimated LOC), language stack, 12-week activity, and top ready-to-fix issues.",
      inputSchema: {
        repo: z.string().describe("GitHub repository URL or owner/name (e.g. supabase/supabase)"),
      },
    },
    async ({ repo }) => {
      try {
        const data = await analyzeGithubRepository(repo);
        return toJsonText({
          slug: data.slug,
          url: data.url,
          description: data.description,
          defaultBranch: data.defaultBranch,
          stats: data.stats,
          languages: data.languages,
          topReadyIssues: data.issues.slice(0, 10).map((i) => ({
            number: i.number,
            title: i.title,
            category: i.category,
            difficulty: i.difficulty,
            readiness: i.readiness,
            labels: i.labels,
            comments: i.comments,
            url: i.url,
          })),
        });
      } catch (err) {
        return toToolError(err);
      }
    },
  );

  server.registerTool(
    "get_issue_context",
    {
      title: "Get Issue Context",
      description:
        "Fetch full structured context for a GitHub issue: original body, AI contributor brief, verified file paths to investigate, readiness score breakdown, difficulty estimate, and linked PR count.",
      inputSchema: {
        repo: z.string().describe("GitHub repository URL or owner/name"),
        issue_number: z.number().int().positive().describe("GitHub issue number"),
      },
    },
    async ({ repo, issue_number }) => {
      try {
        const { slug } = parseRepoSlug(repo);
        const details = await fetchIssueDetails(slug, issue_number);
        const enriched = await generateIssueBrief({
          slug,
          rawIssue: details.issue,
          comments: details.comments,
          repoFiles: details.repoFiles,
          linkedPrCount: details.linkedPrCount,
        });
        return toJsonText({
          repository: slug,
          issue: enriched,
          linkedPrCount: details.linkedPrCount,
          recentCommentsCount: details.comments.length,
        });
      } catch (err) {
        return toToolError(err);
      }
    },
  );

  server.registerTool(
    "get_issue_discussions",
    {
      title: "Get Issue Discussions",
      description:
        "Retrieve comments and maintainer discussion from a specific GitHub issue so an agent can understand prior context and constraints.",
      inputSchema: {
        repo: z.string().describe("GitHub repository URL or owner/name"),
        issue_number: z.number().int().positive().describe("GitHub issue number"),
        limit: z.number().int().min(1).max(30).optional().describe("Max comments to return (default 15)"),
      },
    },
    async ({ repo, issue_number, limit = 15 }) => {
      try {
        const { slug } = parseRepoSlug(repo);
        const details = await fetchIssueDetails(slug, issue_number);
        return toJsonText({
          repository: slug,
          issueNumber: issue_number,
          title: details.issue.title,
          linkedPrCount: details.linkedPrCount,
          comments: details.comments.slice(0, limit),
        });
      } catch (err) {
        return toToolError(err);
      }
    },
  );

  server.registerTool(
    "search_repository_code",
    {
      title: "Search Repository Code",
      description:
        "Search file paths and code inside a public GitHub repository to locate modules relevant to an issue.",
      inputSchema: {
        repo: z.string().describe("GitHub repository URL or owner/name"),
        query: z.string().min(2).describe("Keywords, symbol name, or path fragment to search for"),
      },
    },
    async ({ repo, query }) => {
      try {
        const result = await searchRepoCode(repo, query);
        return toJsonText(result);
      } catch (err) {
        return toToolError(err);
      }
    },
  );

  server.registerTool(
    "get_contribution_guidelines",
    {
      title: "Get Contribution Guidelines",
      description:
        "Fetch CONTRIBUTING.md, pull request template, and package.json scripts (test/lint/build) for a repository.",
      inputSchema: {
        repo: z.string().describe("GitHub repository URL or owner/name"),
      },
    },
    async ({ repo }) => {
      try {
        const guidelines = await fetchContributionGuidelines(repo);
        return toJsonText(guidelines);
      } catch (err) {
        return toToolError(err);
      }
    },
  );

  return server;
}
