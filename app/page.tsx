"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { IssueComment } from "../lib/types";
import { ContributorsView } from "./components/ContributorsView";
import { IssuesView } from "./components/IssuesView";
import { McpView } from "./components/McpView";
import { repos as initialRepos, type Issue, type Repo } from "./data";

type Theme = "light" | "dark";
type AgentName = (typeof AGENTS)[number];
type PageTab = "dashboard" | "issues" | "contributors" | "mcp";
type IssueSort = "readiness" | "newest" | "oldest" | "most-approached" | "least-approached";

const NAV_TABS: Array<{ id: PageTab; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "issues", label: "Issues" },
  { id: "contributors", label: "Contributors" },
  { id: "mcp", label: "MCP" },
];

const ISSUE_SORTS: Array<{ id: IssueSort; label: string }> = [
  { id: "readiness", label: "Sort: Readiness" },
  { id: "newest", label: "Sort: New issues" },
  { id: "oldest", label: "Sort: Old issues" },
  { id: "most-approached", label: "Sort: Most approached" },
  { id: "least-approached", label: "Sort: Least approached" },
];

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
  if (score >= 85) return "var(--color-mint)";
  if (score >= 70) return "var(--color-amber2)";
  return "var(--color-rose2)";
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function buildMcpConfigSnippet(agent: AgentName, origin: string): string {
  const mcpUrl = `${origin}/api/mcp`;
  if (agent === "Codex") {
    return [
      "# Add to ~/.codex/config.toml",
      "[mcp_servers.openly]",
      `url = "${mcpUrl}"`,
    ].join("\n");
  }
  return JSON.stringify(
    {
      mcpServers: {
        openly: {
          serverUrl: mcpUrl,
          url: mcpUrl,
        },
      },
    },
    null,
    2,
  );
}

function SunIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function Ring({ score, size = 46 }: { score: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth="3" />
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
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-mono text-[13px] font-semibold">
        {score}
      </span>
    </div>
  );
}

function buildSmoothLine(pts: ReadonlyArray<readonly [number, number]>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const cx = ((x0 + x1) / 2).toFixed(1);
    d += ` C${cx},${y0.toFixed(1)} ${cx},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

function AreaChart({ data, series }: { data: number[]; series?: Repo["activitySeries"] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 560;
  const h = 156;
  const padY = 10;
  const opened = series ? series.map((s) => s.opened) : data;
  const closed = series ? series.map((s) => s.closed) : data.map((v) => Math.round(v * 0.55));
  const len = Math.max(opened.length, 2);
  const max = Math.max(...opened, ...closed, 1) * 1.15;

  const toPoints = (vals: number[]) =>
    vals.map((v, i) => [
      (i / Math.max(1, len - 1)) * w,
      h - padY - (v / max) * (h - padY * 2),
    ] as const);

  const openPts = toPoints(opened);
  const closePts = toPoints(closed);
  const openLine = buildSmoothLine(openPts);
  const closeLine = buildSmoothLine(closePts);
  const openArea = `${openLine} L${w},${h} L0,${h} Z`;
  const closeArea = `${closeLine} L${w},${h} L0,${h} Z`;

  function handleMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (len - 1));
    setHoverIdx(idx);
  }

  const activePoint = hoverIdx !== null ? series?.[hoverIdx] : null;
  const activeX = hoverIdx !== null ? (openPts[hoverIdx]?.[0] ?? 0) : 0;
  const activeOpenY = hoverIdx !== null ? (openPts[hoverIdx]?.[1] ?? h) : h;
  const activeCloseY = hoverIdx !== null ? (closePts[hoverIdx]?.[1] ?? h) : h;
  const leftPct = hoverIdx !== null ? (hoverIdx / Math.max(1, len - 1)) * 100 : 0;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[156px] w-full cursor-crosshair overflow-visible"
        preserveAspectRatio="none"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="12-week repository issue activity chart"
      >
        <defs>
          <linearGradient id="openlyOpenGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-chart-open)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--color-chart-open)" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="openlyCloseGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-chart-close)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--color-chart-close)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={w} y1={h * f} y2={h * f} stroke="var(--color-chart-grid)" strokeWidth="1" />
        ))}
        <path d={openArea} fill="url(#openlyOpenGrad)" />
        <path d={openLine} fill="none" stroke="var(--color-chart-open)" strokeWidth="2.2" />
        <path d={closeArea} fill="url(#openlyCloseGrad)" />
        <path d={closeLine} fill="none" stroke="var(--color-chart-close)" strokeWidth="1.75" opacity="0.9" />

        {hoverIdx !== null && (
          <g>
            <line
              x1={activeX}
              x2={activeX}
              y1={0}
              y2={h}
              stroke="var(--color-line2)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle cx={activeX} cy={activeOpenY} r="4.5" fill="var(--color-chart-open)" stroke="var(--color-panel)" strokeWidth="2" />
            <circle cx={activeX} cy={activeCloseY} r="4" fill="var(--color-chart-close)" stroke="var(--color-panel)" strokeWidth="2" />
          </g>
        )}
      </svg>

      {hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[148px] rounded-xl border border-line2 bg-panel/95 px-3 py-2 text-xs shadow-lg backdrop-blur-md"
          style={{
            left: hoverIdx >= len - 4 ? "auto" : `calc(${leftPct}% + 10px)`,
            right: hoverIdx >= len - 4 ? `calc(${100 - leftPct}% + 10px)` : "auto",
          }}
        >
          <p className="font-mono text-[11px] font-semibold text-bright">
            {activePoint?.rangeLabel ?? activePoint?.label ?? `Week ${hoverIdx + 1}`}
          </p>
          <div className="mt-1.5 space-y-1 tabular-nums">
            <p className="flex items-center justify-between gap-4 text-mist">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-mint" />
                Opened
              </span>
              <span className="font-semibold text-bright">{opened[hoverIdx] ?? 0}</span>
            </p>
            <p className="flex items-center justify-between gap-4 text-mist">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-rose2" />
                Closed
              </span>
              <span className="font-semibold text-bright">{closed[hoverIdx] ?? 0}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Panel({
  title,
  right,
  children,
  className = "",
}: {
  title?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel-card rounded-2xl border border-line bg-panel ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4">
          <h2 className="text-[11px] font-semibold tracking-[0.08em] text-fog uppercase">{title}</h2>
          {right}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

function PillNav({
  activePage,
  onSelect,
  ariaLabel,
  compact = false,
}: {
  activePage: PageTab;
  onSelect: (tab: PageTab) => void;
  ariaLabel: string;
  compact?: boolean;
}) {
  const containerRef = useRef<HTMLElement | null>(null);
  const buttonRefs = useRef<Partial<Record<PageTab, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  useEffect(() => {
    const update = () => {
      const btn = buttonRefs.current[activePage];
      if (!btn) return;
      setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [activePage]);

  return (
    <nav
      ref={containerRef}
      aria-label={ariaLabel}
      className="relative flex items-center gap-1 rounded-full border border-line2 bg-panel/90 p-1 shadow-md backdrop-blur-md"
    >
      {indicator && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-1 bottom-1 rounded-full bg-bright shadow-xs transition-[left,width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          style={{ left: indicator.left, width: indicator.width }}
        />
      )}
      {NAV_TABS.map((tab) => {
        const active = activePage === tab.id;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              buttonRefs.current[tab.id] = el;
            }}
            type="button"
            onClick={() => onSelect(tab.id)}
            aria-current={active ? "page" : undefined}
            className={`relative z-10 rounded-full font-medium transition-colors duration-200 ${
              compact ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm"
            } ${active ? "text-ink" : "text-fog hover:text-bright"}`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}

export default function Home() {
  const [repoList, setRepoList] = useState<Repo[]>([]);
  const [repoSlug, setRepoSlug] = useState<string>("");
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [issueSort, setIssueSort] = useState<IssueSort>("readiness");
  const [query, setQuery] = useState("");
  const [input, setInput] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [notice, setNotice] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [selected, setSelected] = useState<Issue | null>(null);
  const [drawerTab, setDrawerTab] = useState<"brief" | "discussion">("brief");
  const [briefLoading, setBriefLoading] = useState(false);
  const [commentsByIssue, setCommentsByIssue] = useState<Record<string, IssueComment[]>>({});
  const [agent, setAgent] = useState<AgentName>("Codex");
  const [copied, setCopied] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);
  const [theme, setTheme] = useState<Theme>("light");
  const [activePage, setActivePage] = useState<PageTab>("dashboard");
  const [navDirection, setNavDirection] = useState<"right" | "left">("right");
  const [health, setHealth] = useState<{
    authenticated: boolean;
    remaining: number | null;
    aiProvider: string;
  } | null>(null);

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (current === "dark" || current === "light") {
      setTheme(current);
    }

    const params = new URLSearchParams(window.location.search);
    const pageParam = params.get("page");
    if (pageParam === "dashboard" || pageParam === "issues" || pageParam === "contributors" || pageParam === "mcp") {
      setActivePage(pageParam);
    }

    const repoParam = params.get("repo");
    if (repoParam) {
      setInput(repoParam);
      void analyze(repoParam);
    }

    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.ok) {
          setHealth({
            authenticated: Boolean(data.github?.authenticated),
            remaining: data.github?.remaining ?? null,
            aiProvider: data.ai?.provider ?? "heuristic",
          });
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selected]);

  function switchTheme(next: Theme) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("openly-theme", next);
    } catch {
      // ignore storage errors
    }
  }

  function switchPage(next: PageTab) {
    const curIdx = NAV_TABS.findIndex((t) => t.id === activePage);
    const nextIdx = NAV_TABS.findIndex((t) => t.id === next);
    setNavDirection(nextIdx >= curIdx ? "right" : "left");
    setActivePage(next);
    try {
      const url = new URL(window.location.href);
      if (next === "dashboard") url.searchParams.delete("page");
      else url.searchParams.set("page", next);
      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore history errors
    }
  }

  const repo: Repo = repoList.find((r) => r.slug === repoSlug) ?? repoList[0] ?? initialRepos[0];

  const visible = useMemo(() => {
    const filtered = repo.issues
      .filter((i) => filter === "All" || i.category === filter || i.labels.some((l) => l.toLowerCase() === filter.toLowerCase()))
      .filter((i) => i.title.toLowerCase().includes(query.toLowerCase()));

    return [...filtered].sort((a, b) => {
      if (issueSort === "newest") {
        const ta = a.createdAt ? Date.parse(a.createdAt) : a.updatedAt ? Date.parse(a.updatedAt) : a.number;
        const tb = b.createdAt ? Date.parse(b.createdAt) : b.updatedAt ? Date.parse(b.updatedAt) : b.number;
        return tb - ta;
      }
      if (issueSort === "oldest") {
        const ta = a.createdAt ? Date.parse(a.createdAt) : a.updatedAt ? Date.parse(a.updatedAt) : a.number;
        const tb = b.createdAt ? Date.parse(b.createdAt) : b.updatedAt ? Date.parse(b.updatedAt) : b.number;
        return ta - tb;
      }
      if (issueSort === "most-approached") {
        const scoreA = a.comments + (a.linkedPrCount ?? 0) * 5;
        const scoreB = b.comments + (b.linkedPrCount ?? 0) * 5;
        return scoreB - scoreA || b.readiness - a.readiness;
      }
      if (issueSort === "least-approached") {
        return a.comments - b.comments || b.readiness - a.readiness;
      }
      return b.readiness - a.readiness;
    });
  }, [repo, filter, query, issueSort]);

  const stats = useMemo(() => {
    const all = repo.issues;
    return {
      total: all.length,
      ready: all.filter((i) => i.readiness >= 75).length,
      beginner: all.filter((i) => i.difficulty === "Beginner").length,
      avg: all.length === 0 ? 0 : Math.round(all.reduce((s, i) => s + i.readiness, 0) / all.length),
    };
  }, [repo]);

  const labelCounts = useMemo(() => {
    const map = new Map<string, number>();
    repo.issues.forEach((i) => i.labels.forEach((l) => map.set(l, (map.get(l) ?? 0) + 1)));
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [repo]);

  const topIssue = useMemo(
    () => [...repo.issues].sort((a, b) => b.readiness - a.readiness)[0],
    [repo],
  );

  async function analyze(targetInput?: string, forceRefresh = false) {
    const target = (targetInput ?? input).trim();
    if (!target) return;

    setAnalyzing(true);
    setNotice(null);

    try {
      const res = await fetch("/api/repos/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoUrl: target, forceRefresh }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: data.error || "Unable to analyze repository." });
        return;
      }

      const loaded: Repo = data.repo;
      setRepoList((prev) => {
        const idx = prev.findIndex((r) => r.slug.toLowerCase() === loaded.slug.toLowerCase());
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = loaded;
          return next;
        }
        return [loaded, ...prev];
      });
      setRepoSlug(loaded.slug);
      setHasAnalyzed(true);
      setFilter("All");
      setQuery("");
      setSelected(null);
      setNotice({
        kind: "info",
        text: `Loaded ${loaded.slug} (${loaded.source === "cache" ? "cached" : "live GitHub data"}, ${loaded.issues.length} open unassigned issues analyzed).`,
      });
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("repo", loaded.slug);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // ignore history errors
      }
    } catch {
      setNotice({ kind: "error", text: "Network error while contacting /api/repos/analyze." });
    } finally {
      setAnalyzing(false);
    }
  }

  function resetToLanding() {
    setHasAnalyzed(false);
    setSelected(null);
    setNotice(null);
    setActivePage("dashboard");
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("repo");
      url.searchParams.delete("page");
      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore history errors
    }
  }

  function switchRepo(slug: string) {
    setFilter("All");
    setQuery("");
    setNotice(null);
    setSelected(null);

    const existing = repoList.find((r) => r.slug.toLowerCase() === slug.toLowerCase());
    if (existing) {
      setRepoSlug(existing.slug);
      setHasAnalyzed(true);
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("repo", existing.slug);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // ignore history errors
      }
      return;
    }

    setInput(slug);
    void analyze(slug);
  }

  async function openIssue(issue: Issue) {
    setSelected(issue);
    setDrawerTab("brief");
    setCopied(false);

    if (repo.source === "preset") return;

    const issueKey = `${repo.slug}#${issue.number}`;
    if (issue.aiProvider && commentsByIssue[issueKey]) return;

    setBriefLoading(true);
    try {
      const res = await fetch("/api/issues/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: repo.slug, issueNumber: issue.number }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        issue?: Issue;
        comments?: IssueComment[];
      };

      if (data.comments) {
        setCommentsByIssue((prev) => ({ ...prev, [issueKey]: data.comments ?? [] }));
      }
      if (data.issue) {
        const enriched = data.issue;
        setSelected((cur) => (cur?.number === enriched.number ? enriched : cur));
        setRepoList((prev) =>
          prev.map((r) =>
            r.slug === repo.slug
              ? {
                  ...r,
                  issues: r.issues.map((item) => (item.number === enriched.number ? enriched : item)),
                }
              : r,
          ),
        );
      }
    } catch {
      // keep existing heuristic brief visible if request fails
    } finally {
      setBriefLoading(false);
    }
  }

  async function copyTask(issue: Issue) {
    const text = [
      `Use the OpenLY MCP tools (get_issue_context, get_contribution_guidelines, search_repository_code) for:`,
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

  async function copyMcpConfig() {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const snippet = buildMcpConfigSnippet(agent, origin);
    try {
      await navigator.clipboard.writeText(snippet);
      setMcpCopied(true);
      setTimeout(() => setMcpCopied(false), 2000);
    } catch {
      setMcpCopied(false);
    }
  }

  const chartAxisLabels = useMemo(() => {
    if (repo.activitySeries && repo.activitySeries.length >= 4) {
      return [
        repo.activitySeries[0].label,
        repo.activitySeries[4].label,
        repo.activitySeries[8].label,
        repo.activitySeries[repo.activitySeries.length - 1].label,
      ];
    }
    return ["Sep", "Oct", "Nov", "Dec"];
  }, [repo.activitySeries]);

  const selectedComments = selected ? commentsByIssue[`${repo.slug}#${selected.number}`] ?? [] : [];

  return (
    <div className="min-h-screen">
      {/* Top bar — non-sticky, borderless; only the centered pill nav sticks on scroll */}
      {hasAnalyzed ? (
        <>
          <header className="relative z-20">
            <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-6">
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  switchPage("dashboard");
                }}
                className="flex items-center gap-2.5"
              >
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint font-mono text-sm font-bold text-on-mint">
                  {"</>"}
                </span>
                <span className="text-[17px] font-bold tracking-tight">
                  Open<span className="text-mint">LY</span>
                </span>
              </a>

              <div className="flex items-center">
                <div
                  role="group"
                  aria-label="Color theme"
                  className="flex items-center rounded-full border border-line2 bg-panel p-0.5 text-xs shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => switchTheme("light")}
                    aria-pressed={theme === "light"}
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition ${
                      theme === "light" ? "bg-panel2 text-bright ring-1 ring-line2" : "text-fog hover:text-bright"
                    }`}
                  >
                    <SunIcon />
                    <span className="hidden sm:inline">Light</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTheme("dark")}
                    aria-pressed={theme === "dark"}
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition ${
                      theme === "dark" ? "bg-panel2 text-bright ring-1 ring-line2" : "text-fog hover:text-bright"
                    }`}
                  >
                    <MoonIcon />
                    <span className="hidden sm:inline">Dark</span>
                  </button>
                </div>
              </div>
            </div>
          </header>

          {/* Sticky floating circular pill nav */}
          <div className="pointer-events-none sticky top-3 z-30 flex justify-center px-4 pb-2 md:-mt-[54px] md:mb-2.5 md:pb-0">
            <div className="pointer-events-auto">
              <PillNav activePage={activePage} onSelect={switchPage} ariaLabel="Primary navigation" />
            </div>
          </div>
        </>
      ) : (
        <div className="fixed top-5 right-5 z-30">
          <div
            role="group"
            aria-label="Color theme"
            className="flex items-center rounded-full border border-line2 bg-panel p-0.5 text-xs shadow-xs"
          >
            <button
              type="button"
              onClick={() => switchTheme("light")}
              aria-pressed={theme === "light"}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition ${
                theme === "light" ? "bg-panel2 text-bright ring-1 ring-line2" : "text-fog hover:text-bright"
              }`}
            >
              <SunIcon />
              <span className="hidden sm:inline">Light</span>
            </button>
            <button
              type="button"
              onClick={() => switchTheme("dark")}
              aria-pressed={theme === "dark"}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition ${
                theme === "dark" ? "bg-panel2 text-bright ring-1 ring-line2" : "text-fog hover:text-bright"
              }`}
            >
              <MoonIcon />
              <span className="hidden sm:inline">Dark</span>
            </button>
          </div>
        </div>
      )}

      {!hasAnalyzed ? (
        <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center px-5 py-16">
          <div className="rise w-full text-center">
            <div className="mb-6 inline-flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint font-mono text-sm font-bold text-on-mint">
                {"</>"}
              </span>
              <span className="text-lg font-semibold tracking-tight text-bright">
                Open<span className="text-mint">LY</span>
              </span>
            </div>
            <h1 className="text-balance text-4xl font-semibold tracking-[-0.035em] leading-[1.08] text-bright sm:text-[50px]">
              Turn any GitHub repo into{" "}
              <span className="text-mint">your next contribution.</span>
            </h1>
            <p className="mx-auto mt-4 text-[15px] text-fog sm:text-[17px]">
              Paste your repository link.
            </p>
          </div>

          <section className="rise stagger-1 panel-card mt-8 w-full rounded-2xl border border-line2 bg-panel p-2 sm:p-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void analyze();
              }}
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
            >
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-transparent px-3.5">
                <span className="shrink-0 font-mono text-xs text-fog">github.com/</span>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="owner/repository or https://github.com/owner/repo"
                  aria-label="GitHub repository URL"
                  autoFocus
                  className="h-12 w-full bg-transparent text-sm text-bright outline-none placeholder:text-fog/60"
                />
              </div>
              <button
                type="submit"
                disabled={analyzing || !input.trim()}
                className="h-12 shrink-0 rounded-full bg-mint px-7 text-sm font-semibold text-on-mint transition duration-200 hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {analyzing ? "Analyzing…" : "Analyze"}
              </button>
            </form>

            {analyzing && (
              <div className="fade-in mt-3 flex items-center gap-2.5 px-2 pb-1 text-xs text-fog">
                <span className="h-2 w-2 animate-pulse rounded-full bg-mint" />
                Fetching live repository metrics, open issues, and readiness scores from GitHub…
              </div>
            )}

            {notice && !analyzing && (
              <p
                className={`fade-in mt-2.5 px-2 pb-1 text-xs ${
                  notice.kind === "error" ? "text-rose2" : "text-mint"
                }`}
              >
                {notice.text}
              </p>
            )}
          </section>
        </main>
      ) : (
      <main className="fade-in mx-auto max-w-[1440px] overflow-x-hidden px-4 pb-10 lg:px-6">
        {/* Workspace context strip */}
        <div className="rise flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={resetToLanding}
              className="inline-flex items-center gap-1.5 rounded-full border border-line2 bg-panel px-3.5 py-1.5 font-mono text-xs text-fog transition hover:border-fog/50 hover:text-bright"
            >
              ← Paste another link
            </button>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-bright sm:text-xl">
                {repo.slug}
              </h1>
              {notice && (
                <p className={`fade-in text-xs ${notice.kind === "error" ? "text-rose2" : "text-mint"}`}>
                  {notice.text}
                </p>
              )}
            </div>
          </div>

          {repoList.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {repoList.map((r) => (
                <button
                  key={r.slug}
                  onClick={() => switchRepo(r.slug)}
                  className={`rounded-full border px-3 py-1 font-mono text-[11px] transition duration-200 active:scale-[0.98] ${
                    r.slug === repoSlug
                      ? "border-mint/60 bg-mint/10 text-mint"
                      : "border-line2 bg-panel/70 text-fog hover:border-fog/50 hover:text-mist"
                  }`}
                >
                  {r.slug}
                </button>
              ))}
            </div>
          )}
        </div>

        <div
          key={activePage}
          className={`${
            navDirection === "right" ? "slide-in-right" : "slide-in-left"
          } transition-opacity duration-200 ${analyzing ? "opacity-65" : "opacity-100"}`}
        >
        {activePage === "issues" && (
          <IssuesView
            repo={repo}
            chipClass={chipClass}
            readinessColor={readinessColor}
            onSelectIssue={openIssue}
          />
        )}

        {activePage === "contributors" && (
          <ContributorsView repo={repo} onSelectIssue={openIssue} />
        )}

        {activePage === "mcp" && (
          <McpView
            repo={repo}
            agent={agent}
            onSelectAgent={setAgent}
            buildConfigSnippet={buildMcpConfigSnippet}
          />
        )}

        {activePage === "dashboard" && (
        <div className="grid gap-4 xl:grid-cols-12">
          {/* Left rail */}
          <div className="space-y-4 xl:col-span-3">
            <Panel className="rise">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-panel2 text-base font-bold text-bright ring-1 ring-line2">
                  {repo.owner[0].toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[15px] font-semibold tracking-[-0.015em] text-bright">
                      {repo.owner}<span className="font-normal text-fog"> / </span>{repo.name}
                    </p>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-[1.6] text-fog">{repo.description}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  ["Stars", formatCompact(repo.stats.stars)],
                  ["Forks", formatCompact(repo.stats.forks)],
                  ["Contributors", formatCompact(repo.stats.contributorsCount)],
                  ["Commits", formatCompact(repo.stats.commitsCount)],
                  ["Open issues", formatCompact(repo.stats.openIssuesCount)],
                  ["Open PRs", formatCompact(repo.stats.openPrsCount)],
                  ["Est. LOC", formatCompact(repo.stats.estimatedLoc)],
                  ["Source", repo.source === "live" ? "Live API" : repo.source === "cache" ? "Cached" : "Preset"],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-xl border border-line bg-panel2/50 px-3 py-2.5">
                    <p className="text-[11px] font-medium text-fog">{label}</p>
                    <p className="mt-0.5 text-[15px] font-semibold tracking-tight tabular-nums text-bright">{val}</p>
                  </div>
                ))}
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
              <div className="mt-4 flex gap-2">
                <a
                  href={`https://github.com/${repo.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-9 flex-1 items-center justify-center rounded-full border border-line2 text-sm font-medium transition hover:border-fog/50 hover:bg-panel2"
                >
                  Open on GitHub
                </a>
                <button
                  onClick={() => analyze(repo.slug, true)}
                  disabled={analyzing}
                  className="h-9 rounded-full border border-line2 px-3.5 text-xs font-medium text-fog transition hover:border-fog/50 hover:text-bright disabled:opacity-60"
                >
                  Sync live
                </button>
              </div>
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
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[11px] font-bold ${i === 0 ? "bg-mint text-on-mint" : "bg-panel2 text-fog ring-1 ring-line2"}`}>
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
              ].map((s, idx) => (
                <div
                  key={s.label}
                  className={`rise stagger-${idx + 1} panel-card rounded-2xl border border-line bg-panel p-5`}
                >
                  <p className="text-[11px] font-semibold tracking-[0.06em] text-fog uppercase">{s.label}</p>
                  <p className="mt-2.5 text-[30px] leading-none font-semibold tracking-[-0.03em] tabular-nums text-bright">{s.value}</p>
                  <p className="mt-2 text-xs text-fog/90">{s.sub}</p>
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
              <AreaChart data={repo.activity} series={repo.activitySeries} />
              <div className="mt-1 flex justify-between font-mono text-[10px] text-fog/70">
                {chartAxisLabels.map((lbl) => (
                  <span key={lbl}>{lbl}</span>
                ))}
              </div>
            </Panel>

            <Panel
              title="Issue explorer"
              right={
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-fog">{visible.length} shown</span>
                  <button
                    type="button"
                    onClick={() => switchPage("issues")}
                    className="font-mono text-[11px] font-medium text-mint hover:underline"
                  >
                    Full view →
                  </button>
                </div>
              }
              className="rise"
            >
              <div className="mb-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {FILTERS.map((f) => (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        filter === f ? "bg-bright text-ink" : "bg-panel2 text-fog ring-1 ring-line2 hover:text-bright"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search issues"
                    className="h-9 flex-1 rounded-lg border border-line2 bg-ink px-3 text-sm outline-none placeholder:text-fog/60 focus:border-line"
                  />
                  <select
                    aria-label="Sort issues"
                    value={issueSort}
                    onChange={(e) => setIssueSort(e.target.value as IssueSort)}
                    className="h-9 rounded-lg border border-line2 bg-ink px-2.5 text-xs text-mist outline-none focus:border-line"
                  >
                    {ISSUE_SORTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                {visible.map((issue) => (
                  <article
                    key={issue.id}
                    onClick={() => openIssue(issue)}
                    className="group cursor-pointer rounded-xl border border-line bg-panel2/50 p-4 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-line2 hover:bg-panel2 hover:shadow-xs"
                  >
                    <div className="flex items-start gap-3.5">
                      <Ring score={issue.readiness} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium text-fog tabular-nums">
                          <span className="font-mono">#{issue.number}</span> · Updated {issue.updated}
                        </p>
                        <h3 className="mt-1 text-[15px] leading-[1.4] font-semibold tracking-[-0.015em] text-bright">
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
                      <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openIssue(issue);
                          }}
                          className="rounded-full bg-mint px-4 py-2 text-[13px] font-semibold text-on-mint transition hover:brightness-110 active:scale-[0.985]"
                        >
                          Fix this
                        </button>
                        <a
                          href={issue.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-center font-mono text-[11px] text-fog transition hover:text-mint"
                        >
                          GitHub ↗
                        </a>
                      </div>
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
              {topIssue ? (
                <>
                  <div className="flex items-start gap-3">
                    <Ring score={topIssue.readiness} size={54} />
                    <div>
                      <p className="text-[14px] leading-[1.4] font-semibold tracking-[-0.01em] text-bright">{topIssue.title}</p>
                      <p className="mt-1 text-[11px] font-medium text-fog tabular-nums">
                        <span className="font-mono">#{topIssue.number}</span> · {topIssue.difficulty}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3.5 line-clamp-4 text-[13px] leading-[1.6] text-fog">{topIssue.problem}</p>
                  <button
                    onClick={() => openIssue(topIssue)}
                    className="mt-3.5 h-10 w-full rounded-full bg-mint text-sm font-semibold text-on-mint transition hover:brightness-110 active:scale-[0.985]"
                  >
                    Fix this issue
                  </button>
                </>
              ) : (
                <p className="text-[13px] text-fog">No open unassigned issues were found in this repository.</p>
              )}
            </Panel>

            <Panel title="Labels distribution" className="rise">
              {labelCounts.length > 0 ? (
                <ul className="space-y-2.5">
                  {labelCounts.map(([label, count]) => (
                    <li key={label}>
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-medium text-mist">{label}</span>
                        <span className="font-semibold tabular-nums text-fog">{count}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                        <div
                          className="h-full rounded-full bg-mint transition-[width] duration-500 ease-out"
                          style={{ width: `${(count / repo.issues.length) * 100}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-fog">No labels found on open issues.</p>
              )}
            </Panel>

            <Panel title="Agent handoff" className="rise">
              <p className="text-[13px] leading-relaxed text-fog">
                OpenLY exposes a live MCP server at <code className="font-mono text-mist">/api/mcp</code> so your coding agent can fetch issue context, code paths, and contribution rules.
              </p>
              <div className="mt-3 space-y-1.5">
                {AGENTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAgent(a)}
                    className={`flex h-10 w-full items-center justify-between rounded-full border px-4 text-sm transition ${
                      agent === a ? "border-mint/60 bg-mint/10 text-bright" : "border-line2 text-fog hover:text-bright"
                    }`}
                  >
                    {a}
                    {agent === a && <span className="font-mono text-[11px] text-mint">selected</span>}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={copyMcpConfig}
                className="mt-3 h-9 w-full rounded-full border border-line2 text-xs font-medium text-mist transition hover:border-fog/50 hover:bg-panel2 hover:text-bright"
              >
                {mcpCopied ? `Copied ${agent} MCP config` : `Copy ${agent} MCP config`}
              </button>
              <p className="mt-3 font-mono text-[11px] leading-relaxed text-fog/80">
                get_issue_context · get_repository_summary · search_repository_code · get_contribution_guidelines · get_issue_discussions
              </p>
            </Panel>
          </div>
        </div>
        )}
        </div>

        <footer className="mt-6 flex flex-col gap-1 text-xs text-fog/80 sm:flex-row sm:justify-between">
          <p>
            Readiness and difficulty are OpenLY estimates. Verify suggested file paths against the repository before opening a PR.
          </p>
          <p className="font-mono">
            OpenLY · Next.js + GitHub API + MCP ({health?.aiProvider ?? "heuristic"} brief engine)
          </p>
        </footer>
      </main>
      )}

      {/* Issue drawer */}
      {selected && (
        <div className="fixed inset-0 z-40">
          <button
            aria-label="Close issue brief"
            onClick={() => setSelected(null)}
            className="backdrop-fade absolute inset-0 bg-backdrop backdrop-blur-[2px]"
          />
          <aside className="drawer absolute top-0 right-0 flex h-full w-full max-w-[540px] flex-col border-l border-line2 bg-panel shadow-2xl">
            <div className="flex items-start gap-3 border-b border-line p-5">
              <Ring score={selected.readiness} size={56} />
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] text-fog">
                  {repo.slug} · #{selected.number} · Est. {selected.difficulty}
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
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line2 text-fog hover:text-bright"
              >
                ×
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center justify-between border-b border-line px-5 py-2.5">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawerTab("brief")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    drawerTab === "brief" ? "bg-panel2 text-bright ring-1 ring-line2" : "text-fog hover:text-bright"
                  }`}
                >
                  AI contributor brief
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab("discussion")}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    drawerTab === "discussion" ? "bg-panel2 text-bright ring-1 ring-line2" : "text-fog hover:text-bright"
                  }`}
                >
                  Issue & discussion ({selected.comments})
                </button>
              </div>
              {briefLoading && <span className="font-mono text-[11px] text-mint">Analyzing…</span>}
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {(selected.linkedPrCount ?? 0) > 0 && (
                <div className="rounded-lg border border-amber2/40 bg-amber2/10 px-3.5 py-2.5 text-xs text-amber2">
                  {selected.linkedPrCount} pull request(s) already reference this issue on GitHub. Check discussion before starting work.
                </div>
              )}

              {drawerTab === "brief" ? (
                <div key="brief" className="fade-in space-y-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-semibold tracking-[0.14em] text-mint uppercase">
                        AI contributor brief
                      </h3>
                      <span className="rounded border border-line2 px-2 py-0.5 font-mono text-[10px] text-fog">
                        {selected.aiGenerated ? `AI estimate · ${selected.aiProvider}` : "Heuristic estimate"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-mist">
                      <span className="font-semibold text-bright">Problem. </span>
                      {selected.problem}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-mist">
                      <span className="font-semibold text-bright">What to do. </span>
                      {selected.task}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-mist">
                      <span className="font-semibold text-bright">A successful fix. </span>
                      {selected.success}
                    </p>
                    {selected.evidence && (
                      <p className="mt-2.5 rounded-md border border-line bg-panel2/60 px-3 py-2 text-xs text-fog">
                        <span className="font-semibold text-mist">Estimate note: </span>
                        {selected.evidence}
                      </p>
                    )}
                  </div>

                  <div>
                    <h3 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">Investigate first</h3>
                    <ul className="mt-2 space-y-1.5">
                      {selected.investigate.map((x) => (
                        <li key={x} className="flex gap-2 font-mono text-xs leading-relaxed text-mist">
                          <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-mint" />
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
                              className="h-full rounded-full transition-[width] duration-500 ease-out"
                              style={{ width: `${f.value}%`, background: readinessColor(f.value) }}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div key="discussion" className="fade-in space-y-4">
                  <div>
                    <h3 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">Original issue body</h3>
                    <pre className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-panel2/60 p-3 font-sans text-xs leading-relaxed text-mist">
                      {selected.body?.trim() || "Original issue body is loaded for live repositories or on GitHub."}
                    </pre>
                  </div>
                  <div>
                    <h3 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">
                      Recent discussion ({selectedComments.length})
                    </h3>
                    {selectedComments.length > 0 ? (
                      <ul className="mt-2 space-y-2.5">
                        {selectedComments.map((c) => (
                          <li key={c.id} className="rounded-lg border border-line bg-panel2/60 p-3">
                            <div className="flex items-center justify-between text-[11px] text-fog">
                              <span className="font-mono font-semibold text-bright">@{c.author}</span>
                              <span>{c.authorAssociation && c.authorAssociation !== "NONE" ? c.authorAssociation : ""}</span>
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-mist">
                              {c.body.slice(0, 600)}
                              {c.body.length > 600 ? "…" : ""}
                            </p>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-fog">
                        {repo.source === "preset"
                          ? "Click Sync live on the repository card to load live GitHub comments."
                          : briefLoading
                            ? "Loading comments from GitHub…"
                            : "No comments yet on this issue."}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-line p-5">
              <div className="mb-3 grid grid-cols-3 gap-1.5">
                {AGENTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAgent(a)}
                    className={`h-9 rounded-full border text-[13px] font-medium transition ${
                      agent === a ? "border-mint/60 bg-mint/10 text-bright" : "border-line2 text-fog hover:text-bright"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => copyTask(selected)}
                  className="h-11 flex-1 rounded-full bg-mint text-sm font-semibold text-on-mint transition hover:brightness-110 active:scale-[0.985]"
                >
                  {copied ? "Task copied" : `Copy task for ${agent}`}
                </button>
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-11 items-center rounded-full border border-line2 px-4 text-sm font-medium transition hover:border-fog/50 hover:bg-panel2"
                >
                  GitHub issue
                </a>
              </div>
              <p className="mt-2.5 text-center text-[11px] text-fog">
                Point {agent} to <code className="font-mono text-mist">/api/mcp</code> (or <code className="font-mono text-mist">npm run mcp</code>) so it fetches live repo & issue context automatically.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
