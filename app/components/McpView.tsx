"use client";

import { useEffect, useState } from "react";
import type { Repo } from "../../lib/types";

type AgentName = "Codex" | "Claude Code" | "Antigravity";
type McpToolName =
  | "get_repository_summary"
  | "get_issue_context"
  | "get_issue_discussions"
  | "search_repository_code"
  | "get_contribution_guidelines";

const TOOLS: Array<{ name: McpToolName; desc: string; needsIssue?: boolean; needsQuery?: boolean }> = [
  { name: "get_repository_summary", desc: "Overview stats, tech stack, ~LOC, and top ready issues." },
  { name: "get_issue_context", desc: "AI contributor brief, readiness breakdown, and linked PR count.", needsIssue: true },
  { name: "get_issue_discussions", desc: "Recent issue comments and maintainer feedback.", needsIssue: true },
  { name: "search_repository_code", desc: "Search file tree & GitHub code paths in the repo.", needsQuery: true },
  { name: "get_contribution_guidelines", desc: "CONTRIBUTING.md, PR template, and npm scripts." },
];

export function McpView({
  repo,
  agent,
  onSelectAgent,
  buildConfigSnippet,
}: {
  repo: Repo;
  agent: AgentName;
  onSelectAgent: (a: AgentName) => void;
  buildConfigSnippet: (agent: AgentName, origin: string) => string;
}) {
  const defaultIssue = repo.issues[0]?.number ?? 1;
  const [selectedTool, setSelectedTool] = useState<McpToolName>("get_repository_summary");
  const [toolRepo, setToolRepo] = useState(repo.slug);
  const [toolIssue, setToolIssue] = useState(String(defaultIssue));
  const [toolQuery, setToolQuery] = useState("upload");
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState<string>("");
  const [copiedCfg, setCopiedCfg] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    setToolRepo(repo.slug);
    setToolIssue(String(repo.issues[0]?.number ?? 1));
  }, [repo.slug, repo.issues]);

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const configSnippet = buildConfigSnippet(agent, origin);
  const promptSnippet = `Connect to the OpenLY MCP server and inspect ${repo.slug} issue #${defaultIssue} using get_issue_context and get_contribution_guidelines, then propose a minimal scoped fix.`;

  async function copyText(text: string, which: "cfg" | "prompt") {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "cfg") {
        setCopiedCfg(true);
        setTimeout(() => setCopiedCfg(false), 1800);
      } else {
        setCopiedPrompt(true);
        setTimeout(() => setCopiedPrompt(false), 1800);
      }
    } catch {
      // ignore clipboard errors
    }
  }

  async function runTool() {
    setRunning(true);
    setOutput("");
    const toolMeta = TOOLS.find((t) => t.name === selectedTool);
    const args: Record<string, unknown> = { repo: toolRepo.trim() };
    if (toolMeta?.needsIssue) args.issue_number = Number(toolIssue) || 1;
    if (toolMeta?.needsQuery) args.query = toolQuery.trim() || "readme";

    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: { name: selectedTool, arguments: args },
        }),
      });
      const json = await res.json();
      const textContent = json?.result?.content?.[0]?.text;
      if (typeof textContent === "string") {
        setOutput(textContent);
      } else {
        setOutput(JSON.stringify(json, null, 2));
      }
    } catch (err) {
      setOutput(err instanceof Error ? err.message : "Failed to invoke /api/mcp");
    } finally {
      setRunning(false);
    }
  }

  const activeTool = TOOLS.find((t) => t.name === selectedTool)!;

  return (
    <div className="rise grid gap-4 xl:grid-cols-12">
      {/* Left: Client Setup */}
      <div className="space-y-4 xl:col-span-5">
        <section className="panel-card rounded-xl border border-line bg-panel p-5">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-mint uppercase">OpenLY MCP server</p>
          <h2 className="mt-1 text-base font-semibold text-bright">Connect your coding agent</h2>
          <p className="mt-1 text-xs leading-relaxed text-fog">
            OpenLY serves all 5 MCP tools over Streamable HTTP at <code className="font-mono text-mist">/api/mcp</code> and via stdio (<code className="font-mono text-mist">npm run mcp</code>).
          </p>

          <div className="mt-4 grid grid-cols-3 gap-1.5">
            {(["Codex", "Claude Code", "Antigravity"] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onSelectAgent(a)}
                className={`h-9 rounded-full border text-xs font-medium transition ${
                  agent === a ? "border-mint/60 bg-mint/10 text-bright" : "border-line2 text-fog hover:text-bright"
                }`}
              >
                {a}
              </button>
            ))}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">
                {agent} HTTP MCP config
              </span>
              <button
                type="button"
                onClick={() => copyText(configSnippet, "cfg")}
                className="font-mono text-[11px] text-mint hover:underline"
              >
                {copiedCfg ? "Copied!" : "Copy config"}
              </button>
            </div>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-panel2/70 p-3 font-mono text-xs leading-relaxed text-mist">
              {configSnippet}
            </pre>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">
                Starter agent prompt
              </span>
              <button
                type="button"
                onClick={() => copyText(promptSnippet, "prompt")}
                className="font-mono text-[11px] text-mint hover:underline"
              >
                {copiedPrompt ? "Copied!" : "Copy prompt"}
              </button>
            </div>
            <p className="mt-2 rounded-lg border border-line bg-panel2/70 p-3 text-xs leading-relaxed text-mist">
              {promptSnippet}
            </p>
          </div>
        </section>

        <section className="panel-card rounded-xl border border-line bg-panel p-5">
          <h3 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">Registered tools (5)</h3>
          <ul className="mt-3 space-y-2.5">
            {TOOLS.map((t) => (
              <li key={t.name} className="rounded-lg border border-line bg-panel2/50 px-3 py-2.5">
                <p className="font-mono text-xs font-semibold text-bright">{t.name}</p>
                <p className="mt-0.5 text-xs text-fog">{t.desc}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Right: Live MCP Playground */}
      <div className="xl:col-span-7">
        <section className="panel-card rounded-xl border border-line bg-panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div>
              <h2 className="text-base font-semibold text-bright">Live MCP tool playground</h2>
              <p className="text-xs text-fog">Send a real JSON-RPC <code className="font-mono">tools/call</code> request to <code className="font-mono">/api/mcp</code>.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/40 bg-mint/10 px-2.5 py-0.5 font-mono text-[11px] text-mint">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" /> Online
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">Tool</label>
              <select
                value={selectedTool}
                onChange={(e) => setSelectedTool(e.target.value as McpToolName)}
                className="mt-1.5 h-10 w-full rounded-lg border border-line2 bg-ink px-3 font-mono text-xs text-bright outline-none focus:border-mint/60"
              >
                {TOOLS.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">Repository</label>
              <input
                value={toolRepo}
                onChange={(e) => setToolRepo(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-line2 bg-ink px-3 font-mono text-xs text-bright outline-none focus:border-mint/60"
              />
            </div>
            {activeTool.needsIssue && (
              <div>
                <label className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">Issue number</label>
                <input
                  type="number"
                  value={toolIssue}
                  onChange={(e) => setToolIssue(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-line2 bg-ink px-3 font-mono text-xs text-bright outline-none focus:border-mint/60"
                />
              </div>
            )}
            {activeTool.needsQuery && (
              <div>
                <label className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">Search query</label>
                <input
                  value={toolQuery}
                  onChange={(e) => setToolQuery(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-line2 bg-ink px-3 font-mono text-xs text-bright outline-none focus:border-mint/60"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={runTool}
            disabled={running}
            className="mt-4 h-10 rounded-full bg-mint px-6 text-sm font-semibold text-on-mint transition hover:brightness-110 active:scale-[0.985] disabled:opacity-60"
          >
            {running ? "Calling /api/mcp…" : `Run ${selectedTool}`}
          </button>

          <div className="mt-4">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">Response payload</p>
            <pre className="mt-2 h-[380px] overflow-auto rounded-xl border border-line bg-panel2/70 p-4 font-mono text-xs leading-relaxed text-mist">
              {output || "// Click Run above to inspect live JSON-RPC output from OpenLY MCP."}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
