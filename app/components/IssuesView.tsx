"use client";

import { useMemo, useState } from "react";
import type { Difficulty, Issue, Repo } from "../../lib/types";

const FILTERS = ["All", "Good first issue", "Bug", "Help wanted", "Documentation", "Enhancement"] as const;
const DIFFICULTIES = ["All", "Beginner", "Intermediate", "Advanced"] as const;
const SORTS = [
  { id: "readiness", label: "Highest readiness" },
  { id: "newest", label: "New issues" },
  { id: "oldest", label: "Old issues" },
  { id: "most-approached", label: "Most approached" },
  { id: "least-approached", label: "Least approached" },
] as const;

type SortId = (typeof SORTS)[number]["id"];

export function IssuesView({
  repo,
  chipClass,
  readinessColor,
  onSelectIssue,
}: {
  repo: Repo;
  chipClass: (label: string) => string;
  readinessColor: (score: number) => string;
  onSelectIssue: (issue: Issue) => void;
}) {
  const [category, setCategory] = useState<(typeof FILTERS)[number]>("All");
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]>("All");
  const [minReadiness, setMinReadiness] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortId>("readiness");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = repo.issues.filter((i) => {
      if (
        category !== "All" &&
        i.category !== category &&
        !i.labels.some((l) => l.toLowerCase() === category.toLowerCase())
      ) {
        return false;
      }
      if (difficulty !== "All" && i.difficulty !== (difficulty as Difficulty)) {
        return false;
      }
      if (i.readiness < minReadiness) return false;
      if (
        q &&
        !i.title.toLowerCase().includes(q) &&
        !String(i.number).includes(q) &&
        !i.labels.some((l) => l.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "least-approached") return a.comments - b.comments || b.readiness - a.readiness;
      if (sortBy === "most-approached") {
        const sa = a.comments + (a.linkedPrCount ?? 0) * 5;
        const sb = b.comments + (b.linkedPrCount ?? 0) * 5;
        return sb - sa || b.readiness - a.readiness;
      }
      if (sortBy === "newest") {
        const ta = a.createdAt ? Date.parse(a.createdAt) : a.updatedAt ? Date.parse(a.updatedAt) : a.number;
        const tb = b.createdAt ? Date.parse(b.createdAt) : b.updatedAt ? Date.parse(b.updatedAt) : b.number;
        return tb - ta;
      }
      if (sortBy === "oldest") {
        const ta = a.createdAt ? Date.parse(a.createdAt) : a.updatedAt ? Date.parse(a.updatedAt) : a.number;
        const tb = b.createdAt ? Date.parse(b.createdAt) : b.updatedAt ? Date.parse(b.updatedAt) : b.number;
        return ta - tb;
      }
      return b.readiness - a.readiness;
    });
  }, [repo.issues, category, difficulty, minReadiness, sortBy, query]);

  const summary = useMemo(() => {
    const total = repo.issues.length;
    const ready = repo.issues.filter((i) => i.readiness >= 75).length;
    const beginner = repo.issues.filter((i) => i.difficulty === "Beginner").length;
    const avg = total === 0 ? 0 : Math.round(repo.issues.reduce((s, i) => s + i.readiness, 0) / total);
    return { total, ready, beginner, avg };
  }, [repo.issues]);

  return (
    <div className="rise space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Total open issues", value: summary.total, sub: `in ${repo.slug}` },
          { label: "Ready to fix (75+)", value: summary.ready, sub: "clear scope & active" },
          { label: "Beginner friendly", value: summary.beginner, sub: "good for a first PR" },
          { label: "Average readiness", value: `${summary.avg}/100`, sub: "across fetched issues" },
        ].map((card) => (
          <div key={card.label} className="panel-card rounded-xl border border-line bg-panel p-4">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">{card.label}</p>
            <p className="mt-2 font-mono text-[28px] leading-none font-bold">{card.value}</p>
            <p className="mt-1.5 text-xs text-fog">{card.sub}</p>
          </div>
        ))}
      </div>

      <section className="panel-card rounded-xl border border-line bg-panel p-4 sm:p-5">
        <div className="flex flex-col gap-3 border-b border-line pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-bright">All issues in {repo.slug}</h2>
              <p className="text-xs text-fog">
                Filter by label, difficulty, or readiness threshold, then click any issue to inspect its AI brief.
              </p>
            </div>
            <span className="rounded-full border border-line2 bg-panel2 px-3 py-1 font-mono text-xs text-mist">
              {filtered.length} of {repo.issues.length} shown
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setCategory(f)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  category === f ? "bg-bright text-ink" : "bg-panel2 text-fog ring-1 ring-line2 hover:text-bright"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5 pt-1 md:flex-row md:items-center">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, #number, or label…"
              className="h-9 flex-1 rounded-lg border border-line2 bg-ink px-3 text-sm outline-none placeholder:text-fog/60 focus:border-mint/60"
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as (typeof DIFFICULTIES)[number])}
                className="h-9 rounded-lg border border-line2 bg-ink px-2.5 text-xs text-mist outline-none focus:border-mint/60"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    Difficulty: {d}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by minimum readiness"
                value={minReadiness}
                onChange={(e) => setMinReadiness(Number(e.target.value))}
                className="h-9 rounded-lg border border-line2 bg-ink px-2.5 text-xs text-mist outline-none focus:border-mint/60"
              >
                <option value={0}>Readiness: Any</option>
                <option value={70}>Readiness: 70+</option>
                <option value={75}>Readiness: 75+ (Ready)</option>
                <option value={85}>Readiness: 85+ (Top picks)</option>
              </select>

              <select
                aria-label="Sort issues"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortId)}
                className="h-9 rounded-lg border border-line2 bg-ink px-2.5 text-xs text-mist outline-none focus:border-mint/60"
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    Sort: {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {filtered.map((issue) => (
            <article
              key={issue.id}
              onClick={() => onSelectIssue(issue)}
              className="group cursor-pointer rounded-xl border border-line bg-panel2/50 p-4 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-line2 hover:bg-panel2 hover:shadow-xs"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <div
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 font-mono text-sm font-bold text-bright"
                    style={{ borderColor: readinessColor(issue.readiness) }}
                  >
                    {issue.readiness}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[11px] text-fog">
                      #{issue.number} · {issue.category} · updated {issue.updated} · {issue.comments} comments
                    </p>
                    <h3 className="mt-0.5 text-[15px] leading-snug font-semibold text-bright">{issue.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-fog">{issue.problem}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-line2 bg-panel px-2.5 py-0.5 font-mono text-[11px] text-mist">
                        {issue.difficulty}
                      </span>
                      {issue.labels.map((l) => (
                        <span key={l} className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${chipClass(l)}`}>
                          {l}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-line pt-3 lg:border-t-0 lg:pt-0">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {issue.factors.map((f) => (
                      <div key={f.label} className="w-14">
                        <p className="truncate text-[10px] text-fog">{f.label.split(" ")[0]}</p>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${f.value}%`, background: readinessColor(f.value) }}
                          />
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-mist">{f.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex shrink-0 flex-col items-stretch gap-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectIssue(issue);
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
              </div>
            </article>
          ))}

          {filtered.length === 0 && (
            <p className="rounded-lg border border-dashed border-line2 p-8 text-center text-sm text-fog">
              No issues match your current filters in {repo.slug}.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
