"use client";

import { useMemo, useState } from "react";
import { repos, type Issue, type Repo } from "./data";

const FILTERS = ["All", "Good first issue", "Bug", "Help wanted", "Documentation", "Enhancement"] as const;
const AGENTS = ["Codex", "Claude Code", "Antigravity"] as const;

const labelStyle: Record<string, string> = {
  "good first issue": "border-violet2/40 bg-violet2/10 text-violet2",
  bug: "border-rose2/40 bg-rose2/10 text-rose2",
  "help wanted": "border-mint/40 bg-mint/10 text-mint",
  documentation: "border-sky2/40 bg-sky2/10 text-sky2",
  enhancement: "border-amber2/40 bg-amber2/10 text-amber2",
};

function chipClass(label: string) {
  return labelStyle[label.toLowerCase()] ?? "border-line2 bg-panel2 text-fog";
}

function readinessColor(score: number) {
  if (score >= 85) return "#2ee6a8";
  if (score >= 70) return "#f5b544";
  return "#fb7185";
}

function Ring({ score, size = 46 }: { score: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1b2329" strokeWidth="3" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={readinessColor(score)}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (score / 100) * c}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-mono text-[13px] font-semibold">
        {score}
      </span>
    </div>
  );
}

function AreaChart({ data }: { data: number[] }) {
  const w = 560;
  const h = 150;
  const max = Math.max(...data) * 1.15;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - (v / max) * h] as const);
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  const lower = data.map((v) => v * 0.55);
  const pts2 = lower.map((v, i) => [(i / (lower.length - 1)) * w, h - (v / max) * h] as const);
  const line2 = pts2.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area2 = `${line2} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[150px] w-full" preserveAspectRatio="none" aria-hidden>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="0" x2={w} y1={h * f} y2={h * f} stroke="#161e24" strokeWidth="1" />
      ))}
      <path d={area} fill="rgba(46,230,168,0.14)" />
      <path d={line} fill="none" stroke="#2ee6a8" strokeWidth="2" />
      <path d={area2} fill="rgba(251,113,133,0.10)" />
      <path d={line2} fill="none" stroke="#fb7185" strokeWidth="1.6" opacity="0.8" />
    </svg>
  );
}

function Panel({ title, right, children, className = "" }: {
  title?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-line bg-panel ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5">
          <h2 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">{title}</h2>
          {right}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export default function Home() {
  const [repoSlug, setRepoSlug] = useState(repos[0].slug);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [query, setQuery] = useState("");
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<Issue | null>(null);
  const [agent, setAgent] = useState<(typeof AGENTS)[number]>("Codex");
  const [copied, setCopied] = useState(false);

  const repo: Repo = repos.find((r) => r.slug === repoSlug) ?? repos[0];

  const visible = useMemo(() => {
    return repo.issues
      .filter((i) => filter === "All" || i.category === filter || i.labels.some((l) => l.toLowerCase() === filter.toLowerCase()))
      .filter((i) => i.title.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => b.readiness - a.readiness);
  }, [repo, filter, query]);

  const stats = useMemo(() => {
    const all = repo.issues;
    return {
      total: all.length,
      ready: all.filter((i) => i.readiness >= 75).length,
      beginner: all.filter((i) => i.difficulty === "Beginner").length,
      avg: Math.round(all.reduce((s, i) => s + i.readiness, 0) / all.length),
    };
  }, [repo]);

  const labelCounts = useMemo(() => {
    const map = new Map<string, number>();
    repo.issues.forEach((i) => i.labels.forEach((l) => map.set(l, (map.get(l) ?? 0) + 1)));
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [repo]);

  const topIssue = [...repo.issues].sort((a, b) => b.readiness - a.readiness)[0];

  function analyze() {
    const cleaned = input.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\/$/, "");
    const match = repos.find((r) => r.slug.toLowerCase() === cleaned.toLowerCase());
    if (match) {
      setRepoSlug(match.slug);
      setFilter("All");
      setNotice(`Showing ${match.slug}. Issues checked on 13 Dec 2026.`);
    } else if (cleaned) {
      setNotice("Live GitHub analysis is not connected in this frontend yet. Try supabase/supabase, freeCodeCamp/freeCodeCamp, zulip/zulip or appwrite/appwrite.");
    }
  }

  function switchRepo(slug: string) {
    setRepoSlug(slug);
    setFilter("All");
    setQuery("");
    setNotice(null);
    setSelected(null);
  }

  async function copyTask(issue: Issue) {
    const text = [
      `Repository: ${repo.slug}`,
      `Issue: #${issue.number} ${issue.title}`,
      `GitHub: ${issue.url}`,
      "",
      `Problem: ${issue.problem}`,
      `What to do: ${issue.task}`,
      "Investigate first:",
      ...issue.investigate.map((x) => `- ${x}`),
      `A successful fix: ${issue.success}`,
      "",
      "Read the contribution guidelines before changing code. Keep the change scoped to this issue and run the relevant tests.",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="min-h-screen">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-line bg-ink/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-4 px-4 lg:px-6">
          <a href="#" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint font-mono text-sm font-bold text-ink">
              {"</>"}
            </span>
            <span className="text-[17px] font-bold tracking-tight">
              Open<span className="text-mint">LY</span>
            </span>
          </a>
          <nav className="ml-4 hidden items-center gap-1 text-sm text-fog md:flex">
            <span className="rounded-md bg-panel2 px-3 py-1.5 font-medium text-white">Dashboard</span>
            <span className="rounded-md px-3 py-1.5 hover:text-white">Issues</span>
            <span className="rounded-md px-3 py-1.5 hover:text-white">Contributors</span>
            <span className="rounded-md px-3 py-1.5 hover:text-white">MCP</span>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden items-center gap-2 text-xs text-fog sm:flex">
              <span className="h-2 w-2 rounded-full bg-mint" /> GitHub connected
            </span>
            <span className="grid h-8 w-8 place-items-center rounded-full bg-panel2 text-xs font-bold ring-1 ring-line2">R</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pb-10 lg:px-6">
        {/* Analyze strip */}
        <div className="rise flex flex-col gap-4 py-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
              Turn any repository into your next contribution.
            </h1>
            <p className="mt-1 text-sm text-fog">
              Paste a GitHub repo. OpenLY reads its issues, scores what is actually ready to fix, and hands the work to your coding agent.
            </p>
          </div>
          <div className="w-full max-w-xl">
            <div className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-line2 bg-panel px-3 focus-within:border-mint/60">
                <span className="font-mono text-xs text-fog">github.com/</span>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && analyze()}
                  placeholder="owner/repository"
                  className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-fog/60"
                />
              </div>
              <button
                onClick={analyze}
                className="h-11 shrink-0 rounded-lg bg-mint px-5 text-sm font-semibold text-ink transition hover:brightness-110"
              >
                Analyze
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {repos.map((r) => (
                <button
                  key={r.slug}
                  onClick={() => switchRepo(r.slug)}
                  className={`rounded-full border px-3 py-1 font-mono text-[11px] transition ${
                    r.slug === repoSlug
                      ? "border-mint/60 bg-mint/10 text-mint"
                      : "border-line2 text-fog hover:border-fog/50 hover:text-mist"
                  }`}
                >
                  {r.slug}
                </button>
              ))}
            </div>
            {notice && <p className="mt-2 text-xs text-amber2">{notice}</p>}
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-12">
          {/* Left rail */}
          <div className="space-y-4 xl:col-span-3">
            <Panel className="rise">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-panel2 text-base font-bold ring-1 ring-line2">
                  {repo.owner[0].toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold">
                    {repo.owner}<span className="text-fog"> / </span>{repo.name}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-fog">{repo.description}</p>
                </div>
              </div>
              <div className="mt-4">
                <div className="flex h-2 overflow-hidden rounded-full">
                  {repo.languages.map((l) => (
                    <span key={l.name} style={{ width: `${l.pct}%`, background: l.color }} />
                  ))}
                </div>
                <ul className="mt-2.5 space-y-1.5">
                  {repo.languages.map((l) => (
                    <li key={l.name} className="flex items-center gap-2 text-xs text-fog">
                      <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                      {l.name}
                      <span className="ml-auto font-mono text-mist">{l.pct}%</span>
                    </li>
                  ))}
                </ul>
              </div>
              <a
                href={`https://github.com/${repo.slug}`}
                target="_blank"
                rel="noreferrer"
                className="mt-4 flex h-9 items-center justify-center rounded-lg border border-line2 text-sm font-medium transition hover:border-fog/50"
              >
                Open on GitHub
              </a>
            </Panel>

            <Panel title="Contribution path" className="rise">
              <ol className="space-y-3.5">
                {[
                  ["Pick a ready issue", "Readiness 75+ means clear, scoped and active."],
                  ["Read the AI brief", "Problem, task and where to investigate."],
                  ["Hand off to your agent", "Codex, Claude Code or Antigravity via MCP."],
                  ["Open the pull request", "Tests green, change scoped to the issue."],
                ].map(([t, d], i) => (
                  <li key={t} className="flex gap-3">
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[11px] font-bold ${i === 0 ? "bg-mint text-ink" : "bg-panel2 text-fog ring-1 ring-line2"}`}>
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium">{t}</p>
                      <p className="text-xs text-fog">{d}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>

          {/* Center */}
          <div className="space-y-4 xl:col-span-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {[
                { label: "Issues in view", value: stats.total, sub: "real, open, unassigned" },
                { label: "Ready to fix", value: stats.ready, sub: "readiness 75 or higher" },
                { label: "Beginner friendly", value: stats.beginner, sub: "scoped for a first PR" },
                { label: "Avg readiness", value: stats.avg, sub: "across shown issues" },
              ].map((s) => (
                <div key={s.label} className="rise rounded-xl border border-line bg-panel p-4">
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">{s.label}</p>
                  <p className="mt-2 font-mono text-[32px] leading-none font-bold">{s.value}</p>
                  <p className="mt-1.5 text-xs text-fog">{s.sub}</p>
                </div>
              ))}
            </div>

            <Panel
              title="Repository activity"
              right={
                <div className="flex items-center gap-3 text-[11px] text-fog">
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-mint" />Opened</span>
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose2" />Closed</span>
                  <span className="rounded border border-line2 px-1.5 py-0.5 font-mono">12 weeks</span>
                </div>
              }
              className="rise"
            >
              <AreaChart data={repo.activity} />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-fog/70">
                <span>Sep</span><span>Oct</span><span>Nov</span><span>Dec</span>
              </div>
            </Panel>

            <Panel
              title="Issue explorer"
              right={<span className="font-mono text-[11px] text-fog">{visible.length} shown</span>}
              className="rise"
            >
              <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="flex flex-wrap gap-1.5">
                  {FILTERS.map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        filter === f ? "bg-white text-ink" : "bg-panel2 text-fog ring-1 ring-line2 hover:text-white"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search issues"
                  className="h-9 rounded-lg border border-line2 bg-ink px-3 text-sm outline-none placeholder:text-fog/60 focus:border-mint/60 sm:ml-auto sm:w-44"
                />
              </div>

              <div className="space-y-2">
                {visible.map((issue) => (
                  <article
                    key={issue.id}
                    onClick={() => setSelected(issue)}
                    className="group cursor-pointer rounded-lg border border-line bg-panel2/60 p-3.5 transition hover:border-line2 hover:bg-panel2"
                  >
                    <div className="flex items-start gap-3">
                      <Ring score={issue.readiness} />
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] text-fog">
                          #{issue.number} · {repo.slug} · updated {issue.updated}
                        </p>
                        <h3 className="mt-0.5 text-[15px] leading-snug font-medium group-hover:text-white">
                          {issue.title}
                        </h3>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {issue.labels.map((l) => (
                            <span key={l} className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${chipClass(l)}`}>
                              {l}
                            </span>
                          ))}
                          <span className="ml-1 text-xs text-fog">{issue.comments} comments</span>
                          <span className="text-xs text-fog">· {issue.difficulty}</span>
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(issue);
                        }}
                        className="shrink-0 rounded-lg bg-mint px-3.5 py-2 text-[13px] font-semibold text-ink transition hover:brightness-110"
                      >
                        Fix this
                      </button>
                    </div>
                  </article>
                ))}
                {visible.length === 0 && (
                  <p className="rounded-lg border border-dashed border-line2 p-6 text-center text-sm text-fog">
                    No issues match this filter in {repo.slug}. Try another category.
                  </p>
                )}
              </div>
            </Panel>
          </div>

          {/* Right rail */}
          <div className="space-y-4 xl:col-span-3">
            <Panel title="Start here" className="rise">
              <div className="flex items-start gap-3">
                <Ring score={topIssue.readiness} size={54} />
                <div>
                  <p className="text-sm leading-snug font-medium">{topIssue.title}</p>
                  <p className="mt-1 font-mono text-[11px] text-fog">#{topIssue.number} · {topIssue.difficulty}</p>
                </div>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-fog">{topIssue.problem}</p>
              <button
                onClick={() => setSelected(topIssue)}
                className="mt-3.5 h-10 w-full rounded-lg bg-mint text-sm font-semibold text-ink transition hover:brightness-110"
              >
                Fix this issue
              </button>
            </Panel>

            <Panel title="Labels distribution" className="rise">
              <ul className="space-y-2.5">
                {labelCounts.map(([label, count]) => (
                  <li key={label}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-mist uppercase">{label}</span>
                      <span className="font-mono text-fog">{count}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                      <div
                        className="h-full rounded-full bg-mint"
                        style={{ width: `${(count / repo.issues.length) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel title="Agent handoff" className="rise">
              <p className="text-[13px] leading-relaxed text-fog">
                OpenLY packages the issue, repo context and contribution guidelines, then hands it to your coding agent through MCP.
              </p>
              <div className="mt-3 space-y-1.5">
                {AGENTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAgent(a)}
                    className={`flex h-10 w-full items-center justify-between rounded-lg border px-3 text-sm transition ${
                      agent === a ? "border-mint/60 bg-mint/10 text-white" : "border-line2 text-fog hover:text-white"
                    }`}
                  >
                    {a}
                    {agent === a && <span className="font-mono text-[11px] text-mint">selected</span>}
                  </button>
                ))}
              </div>
              <p className="mt-3 font-mono text-[11px] leading-relaxed text-fog/80">
                get_issue_context · get_repository_summary · search_repository_code · get_contribution_guidelines
              </p>
            </Panel>
          </div>
        </div>

        <footer className="mt-6 flex flex-col gap-1 text-xs text-fog/80 sm:flex-row sm:justify-between">
          <p>Issues shown are real, open and unassigned as checked on 13 Dec 2026. Readiness is an OpenLY estimate.</p>
          <p className="font-mono">OpenLY frontend · Next.js + React + Tailwind</p>
        </footer>
      </main>

      {/* Issue drawer */}
      {selected && (
        <div className="fixed inset-0 z-40">
          <button
            aria-label="Close issue brief"
            onClick={() => setSelected(null)}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <aside className="drawer absolute top-0 right-0 flex h-full w-full max-w-[520px] flex-col border-l border-line2 bg-panel">
            <div className="flex items-start gap-3 border-b border-line p-5">
              <Ring score={selected.readiness} size={56} />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] text-fog">
                  {repo.slug} · #{selected.number} · {selected.difficulty}
                </p>
                <h2 className="mt-1 text-lg leading-snug font-semibold">{selected.title}</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selected.labels.map((l) => (
                    <span key={l} className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${chipClass(l)}`}>
                      {l}
                    </span>
                  ))}
                </div>
              </div>
              <button
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line2 text-fog hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-mint uppercase">AI contributor brief</h3>
                <p className="mt-2 text-sm leading-relaxed text-mist">
                  <span className="font-semibold text-white">Problem. </span>
                  {selected.problem}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-mist">
                  <span className="font-semibold text-white">What to do. </span>
                  {selected.task}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-mist">
                  <span className="font-semibold text-white">A successful fix. </span>
                  {selected.success}
                </p>
              </div>

              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">Investigate first</h3>
                <ul className="mt-2 space-y-1.5">
                  {selected.investigate.map((x) => (
                    <li key={x} className="flex gap-2 text-sm text-mist">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-mint" />
                      {x}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">
                  Readiness {selected.readiness}/100
                </h3>
                <ul className="mt-2.5 space-y-2.5">
                  {selected.factors.map((f) => (
                    <li key={f.label}>
                      <div className="flex justify-between text-xs">
                        <span className="text-mist">{f.label}</span>
                        <span className="font-mono text-fog">{f.value}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${f.value}%`, background: readinessColor(f.value) }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="border-t border-line p-5">
              <div className="mb-3 grid grid-cols-3 gap-1.5">
                {AGENTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAgent(a)}
                    className={`h-9 rounded-lg border text-[13px] font-medium transition ${
                      agent === a ? "border-mint/60 bg-mint/10 text-white" : "border-line2 text-fog hover:text-white"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => copyTask(selected)}
                  className="h-11 flex-1 rounded-lg bg-mint text-sm font-semibold text-ink transition hover:brightness-110"
                >
                  {copied ? "Task copied" : `Copy task for ${agent}`}
                </button>
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-11 items-center rounded-lg border border-line2 px-4 text-sm font-medium transition hover:border-fog/50"
                >
                  GitHub issue
                </a>
              </div>
              <p className="mt-2.5 text-center text-[11px] text-fog">
                MCP handoff connects in the next build. For now the full task package copies to your clipboard.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
