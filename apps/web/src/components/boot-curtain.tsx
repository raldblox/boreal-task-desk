"use client";

import { useLayoutEffect } from "react";
import { MARK_PATHS } from "@/components/brand";

/**
 * The opening: the logo's own idea, played once. Light comes on along the seven needles from west
 * to east, the way brightness runs along an auroral arc, and from each needle's north point a ray
 * of the aurora rises, so the curtain hangs on the same w the needles' points draw. The name
 * settles in under it, then the curtain lifts off the page. About two and a half seconds, start to
 * finish; the page loads underneath the whole time.
 *
 * The needles never move, turn or part (brand.md, "Logo"): only light changes on them. The rays,
 * the glow and the stars are illustration.
 *
 * Who sees it: the first full load of the home page in a tab, at its top. The decision is made
 * before first paint by BOOT_SCRIPT (boot-script.ts, in the root layout), which sets html[data-boot="play"]; without
 * it (no script, reduced motion, a later visit, a client-side navigation) the curtain stays hidden
 * (globals.css: "the opening"). Any click, key, touch or wheel lifts it at once.
 */

/** Each needle's north point, from MARK_PATHS (the third point of each path). */
const POINTS = MARK_PATHS.needles.map((d) => {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  return { x: n[4], y: n[5] };
});

/** A fixed random, so the server and the client draw the same sky. */
function seeded(i: number, k: number) {
  const s = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
const q = (v: number) => Math.round(v * 100) / 100;

const STARS = Array.from({ length: 34 }, (_, i) => ({
  x: q(seeded(i, 1) * 100),
  y: q(seeded(i, 2) * 72),
  s: seeded(i, 3) < 0.18 ? 2 : 1,
  d: Math.round(seeded(i, 4) * 500),
  o: q(0.25 + seeded(i, 5) * 0.5),
}));

/** The curtain's lower edge at x (mark units): through the needles' north points, rising away
 * beyond the outer needles, the way an arc lifts toward the horizon on either side. */
function edge(x: number) {
  const first = POINTS[0];
  const last = POINTS[POINTS.length - 1];
  const wave = (u: number) => Math.sin(u * 0.3) * 1.4 * Math.min(1, u / 8);
  if (x <= first.x) return first.y - (first.x - x) * 0.38 + wave(first.x - x);
  if (x >= last.x) return last.y - (x - last.x) * 0.38 + wave(x - last.x);
  const j = POINTS.findIndex((p) => p.x >= x);
  const a = POINTS[j - 1];
  const b = POINTS[j];
  const t = (x - a.x) / (b.x - a.x);
  return a.y + (b.y - a.y) * (t * t * (3 - 2 * t));
}

/** The rays: fine vertical streaks hanging from the edge, tallest and brightest over the mark,
 * fading out beyond it. Each lights in turn from west to east, as the needles do. */
const RAYS = Array.from({ length: 118 }, (_, i) => {
  const x = -40 + i * 0.95 + (seeded(i, 7) - 0.5) * 0.5;
  const weight = Math.exp(-(((x - 16) / 27) ** 2));
  const h = (24 + seeded(i, 8) * 58) * (0.35 + 0.65 * weight);
  return {
    x: q(x),
    y: q(edge(x) - 0.9),
    w: q(0.3 + seeded(i, 9) * 1.1),
    h: q(h),
    o: q((0.3 + seeded(i, 10) * 0.7) * weight),
    d: Math.round(200 + ((x + 40) / 112) * 700 + seeded(i, 11) * 90),
    f: Math.round(900 + seeded(i, 12) * 1400),
  };
});

/** When this page load first mounted the curtain: the hydration of the page the opening played on. */
let firstMount: number | null = null;

export function BootCurtain() {
  useLayoutEffect(() => {
    const html = document.documentElement;
    firstMount ??= performance.now();
    if (html.dataset.boot !== "play") {
      // "played": the curtain lifted before hydration. On this load's own page keep it, so the
      // hero's entrance runs on (boot-script.ts); React's development re-run comes within moments.
      if (html.dataset.boot === "played" && performance.now() - firstMount < 500) return;
      // A client-side visit, or nothing to play: make sure nothing holds the page.
      if (html.dataset.boot !== "done") html.dataset.boot = "done";
      return;
    }
    const lift = () => {
      if (html.dataset.boot !== "play") return;
      html.dataset.boot = "skip";
      window.setTimeout(() => (html.dataset.boot = "done"), 260);
    };
    const opts = { once: true, passive: true } as const;
    for (const e of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(e, lift, opts);
    return () => {
      for (const e of ["pointerdown", "keydown", "wheel", "touchstart"]) window.removeEventListener(e, lift);
      // Leaving the page mid-opening ends it. Only once the curtain is really gone: React's
      // development re-run calls this and mounts again at once, with the curtain still there.
      window.setTimeout(() => {
        if (html.dataset.boot === "play" && !document.querySelector(".boot-curtain")) html.dataset.boot = "done";
      });
    };
  }, []);

  return (
    <div className="boot-curtain" aria-hidden="true">
      <div className="boot-stars">
        {STARS.map((s, i) => (
          <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}ms`, "--o": s.o } as React.CSSProperties} />
        ))}
      </div>
      <div className="boot-figure">
        <svg viewBox="0 0 32 32" className="boot-mark" overflow="visible">
          <defs>
            <linearGradient id="boot-ray" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="oklch(0.90 0.10 180)" stopOpacity="1" />
              <stop offset="0.12" stopColor="oklch(0.82 0.15 168)" stopOpacity="0.7" />
              <stop offset="0.5" stopColor="oklch(0.74 0.15 165)" stopOpacity="0.22" />
              <stop offset="1" stopColor="oklch(0.70 0.12 200)" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="boot-sheet">
              <stop offset="0" stopColor="oklch(0.78 0.13 172)" stopOpacity="0.2" />
              <stop offset="0.6" stopColor="oklch(0.70 0.12 185)" stopOpacity="0.06" />
              <stop offset="1" stopColor="oklch(0.70 0.12 185)" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* The curtain: fine rays hanging from the needles' points, up past the top of the screen. */}
          <ellipse cx="16" cy="-16" rx="58" ry="30" fill="url(#boot-sheet)" className="boot-sheet" />
          <g>
            {RAYS.map((r, i) => (
              <rect
                key={i}
                className="boot-ray"
                x={r.x - r.w / 2}
                y={r.y - r.h}
                width={r.w}
                height={r.h}
                fill="url(#boot-ray)"
                style={{ "--o": r.o, "--d": `${r.d}ms`, "--f": `${r.f}ms` } as React.CSSProperties}
              />
            ))}
          </g>
          {/* The needles: always there, faint, then lit one after the next. */}
          {MARK_PATHS.needles.map((d, i) => (
            <g key={d} style={{ "--n": i } as React.CSSProperties}>
              <path d={d} className="fill-primary opacity-15" />
              <path d={d} className="boot-lit fill-primary" />
              <path d={d} className="boot-flash" fill="white" />
            </g>
          ))}
        </svg>
        <p className="boot-name">boreal.work</p>
      </div>
    </div>
  );
}
