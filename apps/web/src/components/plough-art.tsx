// The home hero's picture: the Plough, the seven stars the logo's seven needles stand for, drawn as a
// star chart of the path a task takes from brief to settlement. Its two pointer stars lead on to the
// North Star, where the pay lands. Hand-built SVG (brand.md, "Illustration"): a soft glow of sky
// behind, a field of faint stars, hairline circles of the sky turning about the North Star and a
// compass ring on it. The stars light one after another as it arrives; then a light travels the
// route, brightening each stage as it passes, and rests at the North Star before it goes round
// again (globals.css, "the plough"). Everything stands still under reduced motion.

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

export function PloughArt({ className = "" }: { className?: string }) {
  return (
    <figure className={`plough ${className}`}>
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
          <radialGradient id="plough-white">
            <stop offset="0%" stopColor="var(--foreground)" stopOpacity="0.5" />
            <stop offset="100%" stopColor="var(--foreground)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* The sky's glow, deepest behind the bowl. */}
        <ellipse cx={300} cy={220} rx={300} ry={210} fill="url(#plough-nebula)" />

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
          <g key={star.label} className="plough-star" style={css({ "--i": i, "--at": AT[i] })}>
            <circle cx={star.x} cy={star.y} r={26} fill="url(#plough-glow)" className="plough-flare" />
            <g className="text-foreground" stroke="currentColor" strokeWidth={0.6} strokeOpacity={0.3}>
              <line x1={star.x} y1={star.y - 22} x2={star.x} y2={star.y + 22} />
              <line x1={star.x - 16} y1={star.y} x2={star.x + 16} y2={star.y} />
            </g>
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
        <g className="plough-polaris" style={css({ "--i": 9, "--at": 1 })}>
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
    </figure>
  );
}
