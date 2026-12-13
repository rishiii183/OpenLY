"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RepoContributor } from "../../lib/types";

type ContinentPoly = Array<[number, number]>; // [lat, lng]

// Simplified continent outlines [lat, lng] for crisp orthographic Earth rendering
const CONTINENTS: ContinentPoly[] = [
  // North America
  [
    [70, -162], [71, -156], [69, -135], [70, -110], [63, -92], [58, -78], [52, -56],
    [45, -66], [41, -70], [35, -75], [25, -80], [29, -85], [29, -95], [21, -97],
    [21, -87], [15, -83], [9, -79], [8, -77], [14, -92], [19, -104], [24, -110],
    [32, -117], [38, -123], [48, -125], [58, -137], [60, -149], [55, -162], [63, -166],
  ],
  // South America
  [
    [11, -74], [10, -62], [5, -52], [0, -49], [-5, -35], [-13, -38], [-23, -42],
    [-33, -53], [-41, -64], [-52, -68], [-55, -67], [-50, -75], [-38, -73],
    [-22, -70], [-12, -77], [-4, -81], [4, -77],
  ],
  // Europe
  [
    [36, -9], [43, -9], [44, -2], [48, -4], [51, 2], [54, 8], [58, 6], [63, 6],
    [70, 20], [70, 30], [66, 40], [60, 30], [55, 21], [54, 14], [46, 14],
    [40, 18], [38, 24], [41, 29], [45, 29], [44, 15], [40, 14], [44, 8], [41, 2], [36, -5],
  ],
  // Africa
  [
    [35, -6], [37, 10], [32, 15], [31, 32], [22, 37], [12, 44], [11, 51],
    [2, 45], [-10, 40], [-25, 33], [-34, 26], [-34, 18], [-22, 14], [-6, 12],
    [4, 9], [5, -4], [8, -13], [15, -17], [24, -16],
  ],
  // Asia
  [
    [42, 29], [41, 41], [37, 36], [30, 33], [13, 44], [16, 54], [25, 57],
    [25, 67], [20, 73], [8, 77], [16, 81], [22, 91], [16, 97], [2, 103],
    [10, 105], [20, 107], [23, 117], [31, 122], [38, 121], [40, 129], [43, 134],
    [53, 141], [62, 165], [66, 172], [70, 160], [73, 125], [73, 85], [68, 60],
    [60, 58], [52, 50], [46, 48],
  ],
  // Japan
  [
    [31, 131], [35, 136], [39, 141], [44, 145], [42, 140], [36, 136], [33, 130],
  ],
  // UK / Ireland
  [
    [50, -5], [53, -3], [58, -5], [57, -2], [52, 1], [51, 1],
  ],
  // Australia
  [
    [-12, 131], [-12, 136], [-15, 141], [-11, 142], [-20, 149], [-28, 153],
    [-37, 150], [-38, 141], [-34, 135], [-32, 126], [-34, 115], [-22, 114], [-15, 124],
  ],
];

function degToRad(d: number) {
  return (d * Math.PI) / 180;
}

function projectPoint(
  latDeg: number,
  lngDeg: number,
  centerLatDeg: number,
  centerLngDeg: number,
  radius: number,
  cx: number,
  cy: number,
) {
  const lat = degToRad(latDeg);
  const lng = degToRad(lngDeg);
  const cLat = degToRad(centerLatDeg);
  const cLng = degToRad(centerLngDeg);

  const cosC =
    Math.sin(cLat) * Math.sin(lat) +
    Math.cos(cLat) * Math.cos(lat) * Math.cos(lng - cLng);

  const x = cx + radius * Math.cos(lat) * Math.sin(lng - cLng);
  const y =
    cy -
    radius *
      (Math.cos(cLat) * Math.sin(lat) -
        Math.sin(cLat) * Math.cos(lat) * Math.cos(lng - cLng));

  return { x, y, visible: cosC > 0.05, depth: cosC };
}

type LocatedPin = RepoContributor & {
  plotLat: number;
  plotLng: number;
};

export function ContributorsGlobe({
  contributors,
  repoSlug,
  totalCount,
  loading,
}: {
  contributors: RepoContributor[];
  repoSlug: string;
  totalCount: number;
  loading: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef({ lat: 20, lng: -20 });
  const targetRef = useRef<{ lat: number; lng: number } | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number; lat: number; lng: number }>({
    active: false,
    x: 0,
    y: 0,
    lat: 20,
    lng: -20,
  });
  const pausedRef = useRef(false);

  const [renderRot, setRenderRot] = useState({ lat: 20, lng: -20 });
  const [activeLogin, setActiveLogin] = useState<string | null>(null);

  const { located, unlisted } = useMemo(() => {
    const withGeo: LocatedPin[] = [];
    const withoutGeo: RepoContributor[] = [];
    const sameSpotCount = new Map<string, number>();

    for (const c of contributors) {
      if (typeof c.lat === "number" && typeof c.lng === "number") {
        const key = `${c.lat.toFixed(1)},${c.lng.toFixed(1)}`;
        const count = sameSpotCount.get(key) ?? 0;
        sameSpotCount.set(key, count + 1);
        const angle = count * 2.39996;
        const spread = count === 0 ? 0 : 4.2 + count * 1.4;
        withGeo.push({
          ...c,
          plotLat: Math.max(-75, Math.min(75, c.lat + Math.sin(angle) * spread)),
          plotLng: c.lng + Math.cos(angle) * spread,
        });
      } else {
        withoutGeo.push(c);
      }
    }
    return { located: withGeo, unlisted: withoutGeo };
  }, [contributors]);

  const size = 440;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 176;

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      if (targetRef.current) {
        const dLat = targetRef.current.lat - rotRef.current.lat;
        const dLng = targetRef.current.lng - rotRef.current.lng;
        rotRef.current.lat += dLat * 0.1;
        rotRef.current.lng += dLng * 0.1;
        if (Math.abs(dLat) < 0.25 && Math.abs(dLng) < 0.25) {
          targetRef.current = null;
        }
      } else if (!dragRef.current.active && !pausedRef.current) {
        rotRef.current.lng = ((rotRef.current.lng + 0.18 + 180) % 360) - 180;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          if (canvas.width !== size * dpr) {
            canvas.width = size * dpr;
            canvas.height = size * dpr;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, size, size);

          const isDark = document.documentElement.dataset.theme === "dark";

          // Outer gold atmosphere halo
          const halo = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius + 34);
          halo.addColorStop(0, isDark ? "rgba(245, 181, 68, 0.22)" : "rgba(217, 155, 38, 0.22)");
          halo.addColorStop(0.6, isDark ? "rgba(245, 181, 68, 0.08)" : "rgba(217, 155, 38, 0.08)");
          halo.addColorStop(1, "rgba(245, 181, 68, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(cx, cy, radius + 34, 0, Math.PI * 2);
          ctx.fill();

          // Sphere ocean fill
          const sphereGrad = ctx.createRadialGradient(
            cx - radius * 0.35,
            cy - radius * 0.35,
            radius * 0.15,
            cx,
            cy,
            radius,
          );
          if (isDark) {
            sphereGrad.addColorStop(0, "#1c1a14");
            sphereGrad.addColorStop(0.65, "#11100c");
            sphereGrad.addColorStop(1, "#090806");
          } else {
            sphereGrad.addColorStop(0, "#fffdf6");
            sphereGrad.addColorStop(0.68, "#f7f1df");
            sphereGrad.addColorStop(1, "#ece0c0");
          }

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fillStyle = sphereGrad;
          ctx.fill();
          ctx.clip();

          // Graticule (latitude / longitude lines)
          ctx.strokeStyle = isDark ? "rgba(245, 181, 68, 0.12)" : "rgba(180, 125, 24, 0.15)";
          ctx.lineWidth = 0.8;

          for (let lat = -60; lat <= 60; lat += 30) {
            ctx.beginPath();
            let started = false;
            for (let lng = -180; lng <= 180; lng += 6) {
              const p = projectPoint(lat, lng, rotRef.current.lat, rotRef.current.lng, radius, cx, cy);
              if (p.visible) {
                if (!started) {
                  ctx.moveTo(p.x, p.y);
                  started = true;
                } else {
                  ctx.lineTo(p.x, p.y);
                }
              } else {
                started = false;
              }
            }
            ctx.stroke();
          }

          for (let lng = -150; lng <= 180; lng += 30) {
            ctx.beginPath();
            let started = false;
            for (let lat = -84; lat <= 84; lat += 6) {
              const p = projectPoint(lat, lng, rotRef.current.lat, rotRef.current.lng, radius, cx, cy);
              if (p.visible) {
                if (!started) {
                  ctx.moveTo(p.x, p.y);
                  started = true;
                } else {
                  ctx.lineTo(p.x, p.y);
                }
              } else {
                started = false;
              }
            }
            ctx.stroke();
          }

          // Continents in warm gold
          ctx.fillStyle = isDark ? "rgba(245, 181, 68, 0.24)" : "rgba(217, 155, 38, 0.28)";
          ctx.strokeStyle = isDark ? "rgba(245, 181, 68, 0.65)" : "rgba(180, 118, 16, 0.72)";
          ctx.lineWidth = 1.1;

          for (const poly of CONTINENTS) {
            const projected = poly.map(([lat, lng]) =>
              projectPoint(lat, lng, rotRef.current.lat, rotRef.current.lng, radius, cx, cy),
            );
            const visiblePts = projected.filter((p) => p.depth > -0.15);
            if (visiblePts.length < 3) continue;

            ctx.beginPath();
            projected.forEach((p, i) => {
              if (i === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }

          ctx.restore();

          // Crisp golden rim border
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.strokeStyle = isDark ? "rgba(245, 181, 68, 0.78)" : "rgba(196, 134, 22, 0.85)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      setRenderRot({ lat: rotRef.current.lat, lng: rotRef.current.lng });
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  function focusContributor(c: LocatedPin) {
    setActiveLogin(c.login);
    targetRef.current = {
      lat: Math.max(-50, Math.min(50, c.plotLat)),
      lng: c.plotLng,
    };
  }

  const projectedPins = useMemo(() => {
    return located
      .map((c) => {
        const p = projectPoint(c.plotLat, c.plotLng, renderRot.lat, renderRot.lng, radius, cx, cy);
        return { contributor: c, ...p };
      })
      .filter((p) => p.visible)
      .sort((a, b) => a.depth - b.depth);
  }, [located, renderRot]);

  const highlighted = contributors.find((c) => c.login === activeLogin) ?? located[0] ?? contributors[0];

  return (
    <section className="panel-card rounded-2xl border border-line bg-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
        <div>
          <h2 className="text-base font-semibold tracking-[-0.015em] text-bright">
            Global contributors to {repoSlug}
          </h2>
          <p className="text-xs text-fog">
            Drag the golden Earth to explore contributors by country ·{" "}
            <span className="font-semibold tabular-nums text-mist">{totalCount.toLocaleString()}</span> total contributors
          </p>
        </div>
        {loading && <span className="font-mono text-xs text-mint">Syncing locations…</span>}
      </div>

      {/* Golden Earth Globe */}
      <div className="mt-5 flex flex-col items-center">
        <div
          className="relative select-none"
          style={{ width: size, height: size, maxWidth: "100%" }}
          onMouseEnter={() => {
            pausedRef.current = true;
          }}
          onMouseLeave={() => {
            pausedRef.current = false;
            dragRef.current.active = false;
          }}
          onPointerDown={(e) => {
            targetRef.current = null;
            dragRef.current = {
              active: true,
              x: e.clientX,
              y: e.clientY,
              lat: rotRef.current.lat,
              lng: rotRef.current.lng,
            };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            rotRef.current.lng = ((dragRef.current.lng - dx * 0.42 + 180) % 360) - 180;
            rotRef.current.lat = Math.max(-55, Math.min(55, dragRef.current.lat + dy * 0.35));
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
        >
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-grab active:cursor-grabbing"
            style={{ width: size, height: size }}
          />

          {/* Overlay contributor tags on visible hemisphere */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {projectedPins.map(({ contributor: c, x, y, depth }) => {
              const isSelected = highlighted?.login === c.login;
              const opacity = Math.min(1, Math.max(0.25, depth * 1.4));
              return (
                <a
                  key={c.login}
                  href={c.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  onMouseEnter={() => setActiveLogin(c.login)}
                  style={{
                    left: `${(x / size) * 100}%`,
                    top: `${(y / size) * 100}%`,
                    opacity,
                  }}
                  className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 hover:z-20 hover:scale-105 ${
                    isSelected ? "z-20 scale-105" : "z-10"
                  }`}
                >
                    <div
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 shadow-md backdrop-blur-md ${
                        isSelected
                          ? "border-amber2 bg-panel/95 text-bright ring-2 ring-amber2/35"
                          : "border-line2 bg-panel/90 text-bright hover:border-amber2/70"
                      }`}
                    >
                      {c.avatarUrl ? (
                        <img src={c.avatarUrl} alt={c.login} className="h-5 w-5 shrink-0 rounded-full" />
                      ) : (
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber2/20 text-[9px] font-bold text-amber2">
                          {c.login[0]?.toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 leading-tight">
                        <p className="max-w-[100px] truncate font-mono text-[10px] font-semibold">
                          @{c.login}
                        </p>
                        <p className="max-w-[110px] truncate text-[9px] text-amber2">
                          {c.country} · {c.contributions.toLocaleString()}
                        </p>
                      </div>
                    </div>
                </a>
              );
            })}
          </div>
        </div>

        {/* Highlighted contributor bar */}
        {highlighted && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3 rounded-full border border-line2 bg-panel2/70 px-4 py-2 text-xs">
            {highlighted.avatarUrl && (
              <img src={highlighted.avatarUrl} alt={highlighted.login} className="h-6 w-6 rounded-full border border-line2" />
            )}
            <a
              href={highlighted.htmlUrl}
              target="_blank"
              rel="noreferrer"
              className="font-mono font-semibold text-bright hover:text-mint"
            >
              @{highlighted.login}
            </a>
            <span className="text-fog">·</span>
            <span className="text-amber2 font-medium">
              {highlighted.country ?? highlighted.location ?? "Location unlisted"}
            </span>
            <span className="text-fog">·</span>
            <span className="tabular-nums text-mist">{highlighted.contributions.toLocaleString()} commits</span>
          </div>
        )}
      </div>

      {/* Country & Contributor Directory */}
      {located.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-fog uppercase">
            Pinned on globe ({located.length})
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {located.map((c) => {
              const active = highlighted?.login === c.login;
              return (
                <button
                  key={c.login}
                  type="button"
                  onClick={() => focusContributor(c)}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition active:scale-[0.98] ${
                    active
                      ? "border-amber2 bg-amber2/10 text-bright"
                      : "border-line2 bg-panel2/50 text-mist hover:border-amber2/60 hover:text-bright"
                  }`}
                >
                  {c.avatarUrl && <img src={c.avatarUrl} alt={c.login} className="h-4 w-4 rounded-full" />}
                  <span className="font-mono font-semibold">@{c.login}</span>
                  <span className="text-[11px] text-fog">{c.country}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {unlisted.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[11px] font-semibold tracking-[0.08em] text-fog uppercase">
              Other top contributors ({unlisted.length})
            </p>
            <p className="text-[11px] text-fog/80">
              No public location set on their GitHub profile
            </p>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {unlisted.map((c) => (
              <a
                key={c.login}
                href={c.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-full border border-line2 bg-panel2/40 px-3 py-1.5 text-xs text-mist transition hover:border-fog/50 hover:text-bright"
              >
                {c.avatarUrl && <img src={c.avatarUrl} alt={c.login} className="h-4 w-4 rounded-full" />}
                <span className="font-mono font-semibold">@{c.login}</span>
                <span className="tabular-nums text-[11px] text-fog">{c.contributions.toLocaleString()}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
