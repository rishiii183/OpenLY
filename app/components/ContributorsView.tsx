"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  ContributionGuidelines,
  ContributorProfileMatch,
  Issue,
  Repo,
  RepoContributor,
} from "../../lib/types";

export function ContributorsView({
  repo,
  onSelectIssue,
}: {
  repo: Repo;
  onSelectIssue: (issue: Issue) => void;
}) {
  const [contributors, setContributors] = useState<RepoContributor[]>([]);
  const [guidelines, setGuidelines] = useState<ContributionGuidelines | null>(null);
  const [loadingRepoMeta, setLoadingRepoMeta] = useState(false);

  const [username, setUsername] = useState("");
  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [profileMatch, setProfileMatch] = useState<ContributorProfileMatch | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingRepoMeta(true);
    fetch("/api/repos/contributors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: repo.slug }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setContributors(data.contributors ?? []);
        setGuidelines(data.guidelines ?? null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingRepoMeta(false);
      });

    return () => {
      active = false;
    };
  }, [repo.slug]);

  async function runMatch() {
    if (!username.trim()) return;
    setMatching(true);
    setMatchError(null);
    try {
      const res = await fetch("/api/contributors/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          repoLanguages: repo.languages.map((l) => l.name),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMatchError(data.error || "Could not inspect GitHub profile.");
        return;
      }
      setProfileMatch(data.match);
    } catch {
      setMatchError("Network error while matching profile.");
    } finally {
      setMatching(false);
    }
  }

  const recommendedIssues = useMemo(() => {
    const sorted = [...repo.issues].sort((a, b) => b.readiness - a.readiness);
    if (!profileMatch) return sorted.slice(0, 3);
    if (profileMatch.overlapLanguages.length === 0) {
      const starter = sorted.filter(
        (i) => i.difficulty === "Beginner" || i.category === "Documentation" || i.category === "Good first issue",
      );
      return (starter.length > 0 ? starter : sorted).slice(0, 4);
    }
    return sorted.slice(0, 4);
  }, [repo.issues, profileMatch]);

  const maxContributions = contributors[0]?.contributions ?? 1;

  return (
    <div className="rise grid gap-4 xl:grid-cols-12">
      {/* Left: Contributor Match + First PR Guide */}
      <div className="space-y-4 xl:col-span-5">
        <section className="panel-card rounded-xl border border-line bg-panel p-5">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-mint uppercase">Contributor match</p>
          <h2 className="mt-1 text-base font-semibold text-bright">Match your GitHub profile to {repo.slug}</h2>
          <p className="mt-1 text-xs leading-relaxed text-fog">
            Enter your GitHub username to compare your recent languages against {repo.name}&apos;s stack and find issues that fit your background.
          </p>

          <div className="mt-3 flex gap-2">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && runMatch()}
              placeholder="GitHub username (e.g. gaearon)"
              className="h-10 flex-1 rounded-lg border border-line2 bg-ink px-3 text-sm outline-none placeholder:text-fog/60 focus:border-mint/60"
            />
            <button
              type="button"
              onClick={runMatch}
              disabled={matching}
              className="h-10 shrink-0 rounded-lg bg-mint px-4 text-sm font-semibold text-on-mint transition hover:brightness-110 disabled:opacity-60"
            >
              {matching ? "Matching…" : "Match"}
            </button>
          </div>
          {matchError && <p className="mt-2 text-xs text-rose2">{matchError}</p>}

          {profileMatch && (
            <div className="mt-4 rounded-xl border border-line2 bg-panel2/60 p-4">
              <div className="flex items-center gap-3">
                {profileMatch.avatarUrl && (
                  <img
                    src={profileMatch.avatarUrl}
                    alt={profileMatch.username}
                    className="h-10 w-10 rounded-full border border-line2"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <a
                    href={profileMatch.htmlUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-sm font-semibold text-bright hover:underline"
                  >
                    @{profileMatch.username}
                  </a>
                  <p className="text-xs text-fog">{profileMatch.publicRepos} public repositories</p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-mist">{profileMatch.matchSummary}</p>
              {profileMatch.topLanguages.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {profileMatch.topLanguages.map((lang) => {
                    const matched = profileMatch.overlapLanguages.includes(lang);
                    return (
                      <span
                        key={lang}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                          matched
                            ? "border-mint/50 bg-mint/10 text-mint"
                            : "border-line2 bg-panel text-fog"
                        }`}
                      >
                        {lang}
                        {matched ? " · match" : ""}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="mt-4 space-y-2">
            <h3 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">
              Recommended starting issues
            </h3>
            {recommendedIssues.map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => onSelectIssue(issue)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-panel2/50 p-3 text-left transition hover:border-line2 hover:bg-panel2"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[11px] text-fog">
                    #{issue.number} · {issue.difficulty} · readiness {issue.readiness}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-medium text-bright">{issue.title}</p>
                </div>
                <span className="shrink-0 font-mono text-xs font-semibold text-mint">Open →</span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel-card rounded-xl border border-line bg-panel p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold tracking-[0.14em] text-fog uppercase">First PR workflow & guidelines</h2>
            {guidelines?.contributingUrl && (
              <a
                href={guidelines.contributingUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-[11px] text-mint hover:underline"
              >
                CONTRIBUTING.md →
              </a>
            )}
          </div>
          <ol className="mt-3 space-y-2.5 text-xs text-mist">
            {[
              `Fork ${repo.slug} and clone locally on a fresh feature branch.`,
              "Install dependencies and verify the existing test suite passes before editing.",
              "Keep your change tightly scoped to the issue and add tests for the fix.",
              "Reference the issue (e.g. Fixes #123) in your pull request description.",
            ].map((step, idx) => (
              <li key={step} className="flex gap-2.5">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-panel2 font-mono text-[10px] font-bold text-bright ring-1 ring-line2">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>

          {guidelines && Object.keys(guidelines.scripts).length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">Detected npm scripts</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(guidelines.scripts)
                  .slice(0, 8)
                  .map(([name]) => (
                    <span
                      key={name}
                      className="rounded border border-line2 bg-panel2 px-2 py-0.5 font-mono text-[11px] text-mist"
                    >
                      npm run {name}
                    </span>
                  ))}
              </div>
            </div>
          )}

          {guidelines?.contributingExcerpt && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-fog uppercase">CONTRIBUTING.md excerpt</p>
              <pre className="mt-2 max-h-44 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-panel2/60 p-3 font-sans text-xs leading-relaxed text-fog">
                {guidelines.contributingExcerpt}
              </pre>
            </div>
          )}
        </section>
      </div>

      {/* Right: Top Repository Contributors */}
      <div className="xl:col-span-7">
        <section className="panel-card rounded-xl border border-line bg-panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div>
              <h2 className="text-base font-semibold text-bright">Top contributors to {repo.slug}</h2>
              <p className="text-xs text-fog">
                Total contributors reported: <span className="font-mono text-mist">{repo.stats.contributorsCount.toLocaleString()}</span>
              </p>
            </div>
            {loadingRepoMeta && <span className="font-mono text-xs text-mint">Syncing from GitHub…</span>}
          </div>

          {contributors.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {contributors.map((c) => (
                <a
                  key={c.login}
                  href={c.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="group rounded-xl border border-line bg-panel2/50 p-3.5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-line2 hover:bg-panel2 hover:shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    {c.avatarUrl ? (
                      <img
                        src={c.avatarUrl}
                        alt={c.login}
                        className="h-10 w-10 shrink-0 rounded-full border border-line2"
                      />
                    ) : (
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-panel font-mono text-xs font-bold text-bright ring-1 ring-line2">
                        {c.login[0]?.toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs font-semibold text-bright group-hover:text-mint">
                        @{c.login}
                      </p>
                      <p className="text-[11px] text-fog">{c.contributions.toLocaleString()} commits</p>
                    </div>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
                    <div
                      className="h-full rounded-full bg-mint"
                      style={{ width: `${Math.max(8, Math.round((c.contributions / maxContributions) * 100))}%` }}
                    />
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-lg border border-dashed border-line2 p-8 text-center text-sm text-fog">
              {loadingRepoMeta
                ? "Loading repository contributors from GitHub…"
                : "Contributor breakdown could not be loaded right now (GitHub rate limit or offline)."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
