# OpenLY

Turn any GitHub repository into your next open source contribution.

Paste a repository link and OpenLY builds a contribution workspace: repository overview, issues organised by label, an AI contributor brief for every issue, a contribution readiness score, and a Fix this handoff to your coding agent (Codex, Claude Code or Antigravity) through MCP.

## Why

GitHub labels an issue "good first issue", but that does not always mean it is ready for a beginner. It might be outdated, unclear, missing reproduction steps, or waiting on details. OpenLY scores every issue on problem clarity, reproducibility, scope control and maintainer activity, then explains the issue in plain language before any code is written.

## Current frontend

- Repository dashboard with language breakdown and activity chart
- Issue explorer with category filters and search
- Real open issues from supabase/supabase, freeCodeCamp/freeCodeCamp, zulip/zulip and appwrite/appwrite, checked on 13 Dec 2026
- Issue brief drawer with readiness factors and investigate-first pointers
- Agent handoff task package (copy to clipboard; MCP server is the next step)

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000

## Stack

Next.js, React, TypeScript, Tailwind CSS.

## Roadmap

- Live GitHub API analysis for any public repository
- OpenLY MCP server: get_issue_context, get_repository_summary, search_repository_code, get_contribution_guidelines
- Contributor matching from a GitHub profile
- First PR mode with a guided fork, branch, test and submit flow
