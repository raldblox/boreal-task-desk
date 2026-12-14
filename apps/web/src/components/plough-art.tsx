"use client";

import { useId, useRef, useState } from "react";

import { SKY_STIR, type SkyStir } from "@/components/sky-stir";

// The home hero's picture: the Plough, the seven stars the logo's seven needles stand for, drawn as a
// star chart of the path a task takes from brief to settlement. Its two pointer stars lead on to the
// North Star, where the pay lands. Hand-built SVG (brand.md, "Illustration"): a soft glow of sky
// behind, a field of faint stars, hairline circles of the sky turning about the North Star and a
// compass ring on it. The stars light one after another as it arrives; then a light travels the
// route, brightening each stage as it passes, and rests at the North Star before it goes round
// again (globals.css, "the plough"). Everything stands still under reduced motion.
//
// It is also the hero's explainer: every star, and the North Star, is a button. Point at one (or
// focus it, arrow keys move between them) and a card beside it says who acts at that stage and what
// happens; that star flares, the others dim, and the aurora behind the hero stirs toward it
// (components/aurora-sky.tsx listens for SKY_STIR). The stages' words come from the page, so the
// numbers in them come from POLICY.

type Star = { x: number; y: number; label: string; dx: number; dy: number; anchor?: "start" | "end" | "middle" };

// Roughly the Plough as it hangs in an autumn evening sky: the handle on the left, the bowl on the right.
const STARS: Star[] = [
  { x: 48, y: 214, label: "Brief", dx: 0, dy: 38, anchor: "middle" },
  { x: 132, y: 178, label: "Fund", dx: 0, dy: -26, anchor: "middle" },
  { x: 208, y: 196, label: "Screen", dx: 0, dy: 38, anchor: "middle" },
  { x: 280, y: 218, label: "Claim", dx: 8, dy: -26, anchor: "start" },
  { x: 294, y: 318, label: "Evidence", dx: -18, dy: 6, anchor: "end" },
  { x: 426, y: 340, label: "Verdict", dx: 0, dy: 40, anchor: "middle" },
  { x: 434, y: 230, label: "Settle", dx: 20, dy: 6, anchor: "start" },
];

const POLARIS = { x: 414, y: 92 };

// The route through the seven, then the bowl closed back to the fourth star.
const ROUTE: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 6],
  [6, 3],
];

// The light's path: brief to settle, then up the pointer to the North Star.
const PATH = [...STARS.map((s) => [s.x, s.y] as const), [POLARIS.x, POLARIS.y] as const];
const LENGTHS = PATH.slice(1).map(([x, y], i) => Math.hypot(x - PATH[i][0], y - PATH[i][1]));
const TOTAL = LENGTHS.reduce((a, b) => a + b, 0);
/** Where along the light's path (0 to 1) each stop is reached. */
const AT = PATH.map((_, i) => LENGTHS.slice(0, i).reduce((a, b) => a + b, 0) / TOTAL);
const ROUTE_D = `M${PATH.map(([x, y]) => `${x} ${y}`).join("L")}`;
/** The light's travel takes this share of each round; the rest is a rest at the North Star. */
const TRAVEL = 0.72;

/** A four-pointed star: two needles crossed, the long one upright. Also the constellation map's stars. */
export function Needles({ x, y, r }: { x: number; y: number; r: number }) {
  const w = r * 0.2;
  const h = r * 0.62;
  return (
    <path
      d={`M${x} ${y - r}L${x + w} ${y}L${x} ${y + r}L${x - w} ${y}Z M${x - h} ${y}L${x} ${y - w}L${x + h} ${y}L${x} ${y + w}Z`}
      fill="currentColor"
    />
  );
}

// A field of faint stars, seeded so the server and the browser draw the same sky.
const DUST = (() => {
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 96 }, (_, i) => {
    const big = rand() > 0.88;
    return {
      x: Math.round(rand() * 560),
      y: Math.round(rand() * 420),
      r: big ? 1.4 : 0.5 + rand() * 0.5,
      o: big ? 0.55 : 0.15 + rand() * 0.25,
      twinkle: big && i % 2 === 0,
      d: Math.round(rand() * 4000),
    };
  });
})();

const css = (v: Record<string, string | number>) => v as React.CSSProperties;

/** What happens at one stage, for its card: who acts, and one or two plain sentences. */
export type PloughStage = { who: string; body: string };


const W = 560;
const H = 420;
// The buttons, in order: the seven stars, then the North Star.
const SPOTS = [...STARS.map((s) => ({ x: s.x, y: s.y, label: s.label })), { x: POLARIS.x, y: POLARIS.y, label: "Paid on proof" }];
const pct = (f: number) => `${Math.round(f * 10000) / 100}%`;

export function PloughArt({ className = "", stages }: { className?: string; stages: PloughStage[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const cardId = useId();

  const open = (i: number, el: HTMLElement | null) => {
    setActive(i);
    setCursor(i);
    if (!el) return;
    const r = el.getBoundingClientRect();
    window.dispatchEvent(new CustomEvent<SkyStir>(SKY_STIR, { detail: { x: r.left + r.width / 2, y: r.top + r.height / 2, amount: 0.55 } }));
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = SPOTS.length;
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % n
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + n) % n
      : e.key === "Home" ? 0
      : e.key === "End" ? n - 1
      : e.key === "Escape" ? -1
      : null;
    if (to === null) return;
    e.preventDefault();
    if (to === -1) return setActive(null);
    buttons.current[to]?.focus();
  };

  const spot = active === null ? null : SPOTS[active];
  const stage = active === null ? null : stages[active];
  // The card opens on the side of the star with room, a little away from it.
  const east = spot ? spot.x / W > 0.5 : false;
  const low = spot ? spot.y / H > 0.5 : false;

  return (
    <figure className={`plough relative ${className}`} data-focus={active !== null || undefined}>
      <svg viewBox="0 0 560 420" className="h-auto w-full overflow-visible" role="img" aria-labelledby="plough-title">
        <title id="plough-title">
          The seven stars of the Plough, one for each stage of a task: brief, fund, screen, claim, evidence, verdict and settle. The last two
          point to the North Star, where the pay is released.
        </title>
        <defs>
          <radialGradient id="plough-nebula" cx="0.58" cy="0.5" r="0.55">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.16" />
            <stop offset="55%" stopColor="var(--primary)" stopOpacity="0.05" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="plough-glow">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.55" />
            <stop offset="45%" stopColor="var(--primary)" stopOpacity="0.14" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </radialGradient>
          {/* The chart's own sky fades out well inside the picture's edges, so its glow, circles
              and stars never stop at a straight line against the aurora behind. */}
          <radialGradient id="plough-vignette" cx="0.56" cy="0.46" r="0.56">
            <stop offset="0%" stopColor="#fff" />
            <stop offset="62%" stopColor="#fff" />
            <stop offset="100%" stopColor="#000" />
          </radialGradient>
          <mask id="plough-sky-mask" maskUnits="userSpaceOnUse" x={-40} y={-40} width={640} height={500}>
            <rect x={-40} y={-40} width={640} height={500} fill="url(#plough-vignette)" />
          </mask>
          <radialGradient id="plough-white">
            <stop offset="0%" stopColor="var(--foreground)" stopOpacity="0.5" />
            <stop offset="100%" stopColor="var(--foreground)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g mask="url(#plough-sky-mask)">
        {/* The sky's glow, deepest behind the bowl. */}
        <ellipse cx={300} cy={220} rx={280} ry={200} fill="url(#plough-nebula)" />

        {/* Circles of the sky turning about the North Star, and the field of stars. */}
        <g className="plough-chart text-foreground" fill="none" stroke="currentColor" strokeWidth={0.6}>
          {[150, 250, 350].map((r) => (
            <circle key={r} cx={POLARIS.x} cy={POLARIS.y} r={r} strokeOpacity={0.07} strokeDasharray={r === 250 ? "1 5" : undefined} />
          ))}
          <line x1={POLARIS.x} y1={POLARIS.y - 80} x2={POLARIS.x} y2={420} strokeOpacity={0.06} />
        </g>
        <g className="text-foreground">
          {DUST.map((d, i) => (
            <circle
              key={i}
              cx={d.x}
              cy={d.y}
              r={d.r}
              fill="currentColor"
              opacity={d.o}
              className={d.twinkle ? "plough-dust-twinkle" : undefined}
              style={d.twinkle ? css({ "--d": `${d.d}ms` }) : undefined}
            />
          ))}
        </g>
        </g>

        {/* The pointers: from the bowl's lip on to the North Star. */}
        <line
          className="plough-pointer text-primary/45"
          style={css({ "--i": 8 })}
          x1={STARS[6].x}
          y1={STARS[6].y - 16}
          x2={POLARIS.x + 1}
          y2={POLARIS.y + 24}
          stroke="currentColor"
          strokeWidth={1.25}
          strokeDasharray="2 6"
          strokeLinecap="round"
        />

        {/* The route, one segment at a time. */}
        <g className="text-primary/55">
          {ROUTE.map(([a, b], i) => (
            <line
              key={`${a}-${b}`}
              className="plough-seg"
              style={css({ "--i": i + 0.5 })}
              x1={STARS[a].x}
              y1={STARS[a].y}
              x2={STARS[b].x}
              y2={STARS[b].y}
              stroke="currentColor"
              strokeWidth={1.25}
              strokeLinecap="round"
            />
          ))}
        </g>

        {/* The light that travels the route: a soft trail and its bright head. */}
        <g aria-hidden className="plough-light text-primary" fill="none" stroke="currentColor" strokeLinecap="round" style={css({ "--travel": TRAVEL })}>
          <path d={ROUTE_D} pathLength={100} strokeWidth={5} strokeOpacity={0.18} strokeDasharray="14 186" className="plough-trail" />
          <path d={ROUTE_D} pathLength={100} strokeWidth={2} strokeDasharray="5 195" className="plough-trail" />
        </g>

        {STARS.map((star, i) => (
          <g key={star.label} className="plough-star" data-on={active === i || undefined} style={css({ "--i": i, "--at": AT[i] })}>
            <circle cx={star.x} cy={star.y} r={26} fill="url(#plough-glow)" className="plough-flare" />
            <circle cx={star.x} cy={star.y} r={7} fill="url(#plough-white)" />
            <g className="text-foreground">
              <Needles x={star.x} y={star.y} r={10} />
            </g>
            <text
              x={star.x + star.dx}
              y={star.y + star.dy}
              textAnchor={star.anchor}
              className="fill-muted-foreground font-mono text-[11px] tracking-[0.14em] uppercase"
            >
              <tspan className="fill-primary">0{i + 1}</tspan> {star.label}
            </text>
          </g>
        ))}

        {/* The North Star, in a compass ring: where every task is meant to end. */}
        <g className="plough-polaris" data-on={active === SPOTS.length - 1 || undefined} style={css({ "--i": 9, "--at": 1 })}>
          <circle cx={POLARIS.x} cy={POLARIS.y} r={44} fill="url(#plough-glow)" className="plough-flare" />
          <g className="text-primary" fill="none" stroke="currentColor">
            <circle cx={POLARIS.x} cy={POLARIS.y} r={26} strokeOpacity={0.45} strokeWidth={0.8} />
            <circle cx={POLARIS.x} cy={POLARIS.y} r={33} strokeOpacity={0.18} strokeWidth={0.6} strokeDasharray="1 4" />
            {[0, 90, 180, 270].map((deg) => (
              <line
                key={deg}
                x1={POLARIS.x}
                y1={POLARIS.y - 26}
                x2={POLARIS.x}
                y2={POLARIS.y - (deg === 0 ? 38 : 31)}
                strokeOpacity={deg === 0 ? 0.7 : 0.4}
                strokeWidth={deg === 0 ? 1.2 : 0.8}
                transform={`rotate(${deg} ${POLARIS.x} ${POLARIS.y})`}
              />
            ))}
          </g>
          <g className="text-primary">
            <Needles x={POLARIS.x} y={POLARIS.y} r={16} />
          </g>
          <text x={POLARIS.x + 46} y={POLARIS.y - 2} className="fill-foreground text-[14px] font-medium tracking-tight">
            Paid on proof
          </text>
          <text x={POLARIS.x + 46} y={POLARIS.y + 15} className="fill-muted-foreground font-mono text-[10px] tracking-[0.14em] uppercase">
            The North Star
          </text>
        </g>
      </svg>

      {/* Every stage is a button over its star: one keyboard stop, arrows between them. */}
      <div role="group" aria-label="The stages of a task: use the arrow keys to move between them" className="absolute inset-0">
        {SPOTS.map((s, i) => (
          <button
            key={s.label}
            ref={(el) => {
              buttons.current[i] = el;
            }}
            type="button"
            tabIndex={i === cursor ? 0 : -1}
            aria-label={i < STARS.length ? `Stage ${i + 1} of ${STARS.length}: ${s.label}` : "The North Star: paid on proof"}
            aria-describedby={active === i ? cardId : undefined}
            onPointerEnter={(e) => e.pointerType === "mouse" && open(i, e.currentTarget)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setActive((a) => (a === i ? null : a))}
            onFocus={(e) => open(i, e.currentTarget)}
            onBlur={() => setActive((a) => (a === i ? null : a))}
            onClick={(e) => (active === i ? setActive(null) : open(i, e.currentTarget))}
            onKeyDown={(e) => onKey(e, i)}
            className="plough-hit absolute size-12 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full outline-none"
            style={{ left: pct(s.x / W), top: pct(s.y / H) }}
          />
        ))}
      </div>

      {spot && stage && (
        <div
          key={active}
          id={cardId}
          role="tooltip"
          className="plough-pop cmap-card pointer-events-none absolute z-10 flex w-[17.5rem] flex-col gap-2 rounded-2xl border p-4"
          data-east={east || undefined}
          style={{
            ...(east ? { right: `calc(${pct(1 - spot.x / W)} + 34px)` } : { left: `calc(${pct(spot.x / W)} + 34px)` }),
            ...(low ? { bottom: `calc(${pct(1 - spot.y / H)} - 18px)` } : { top: `calc(${pct(spot.y / H)} - 18px)` }),
          }}
        >
          <span className="flex items-center justify-between gap-3 font-mono text-[11px] tracking-[0.14em] uppercase">
            <span className="text-primary">{active! < STARS.length ? `0${active! + 1} ${spot.label}` : "The North Star"}</span>
            <span className="text-muted-foreground">{stage.who}</span>
          </span>
          <span className="text-sm leading-relaxed text-foreground/90">{stage.body}</span>
        </div>
      )}

      {/* A quiet invitation, where it never moves anything. */}
      <figcaption aria-hidden className="plough-hint pointer-events-none absolute -bottom-2 left-[6%] font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
        Point at a star to see each stage
      </figcaption>
    </figure>
  );
}
