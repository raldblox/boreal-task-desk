// The home hero's picture: the Plough, the seven stars the logo's seven needles stand for, drawn as
// the path a task takes from brief to settlement. Its two pointer stars lead on to the North Star,
// where the pay lands. Hand-built SVG in flat fills (brand.md, "Illustration"); the stars light one
// after another (globals.css, "the plough"), and stand still under reduced motion.

type Star = { x: number; y: number; label: string; dx: number; dy: number; anchor?: "start" | "end" | "middle" };

// Roughly the Plough as it hangs in an autumn evening sky: the handle on the left, the bowl on the right.
const STARS: Star[] = [
  { x: 36, y: 132, label: "Brief", dx: 0, dy: 34, anchor: "middle" },
  { x: 118, y: 98, label: "Fund", dx: 0, dy: -24, anchor: "middle" },
  { x: 192, y: 116, label: "Screen", dx: 0, dy: 34, anchor: "middle" },
  { x: 262, y: 138, label: "Claim", dx: -14, dy: -20, anchor: "end" },
  { x: 276, y: 236, label: "Evidence", dx: -16, dy: 6, anchor: "end" },
  { x: 404, y: 258, label: "Verdict", dx: 0, dy: 36, anchor: "middle" },
  { x: 412, y: 150, label: "Settle", dx: 18, dy: 6, anchor: "start" },
];

const POLARIS = { x: 392, y: 36 };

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

/** A four-pointed star: two needles crossed, the long one upright. */
function Needles({ x, y, r }: { x: number; y: number; r: number }) {
  const w = r * 0.2;
  const h = r * 0.62;
  return (
    <path
      d={`M${x} ${y - r}L${x + w} ${y}L${x} ${y + r}L${x - w} ${y}Z M${x - h} ${y}L${x} ${y - w}L${x + h} ${y}L${x} ${y + w}Z`}
      fill="currentColor"
    />
  );
}

// A scatter of faint background stars, fixed so the server and client draw the same sky.
const DUST = [
  [62, 40], [150, 30], [214, 54], [318, 72], [350, 18], [480, 92], [470, 210], [500, 300], [330, 320],
  [210, 300], [120, 260], [40, 300], [86, 190], [160, 196], [338, 190], [24, 60], [256, 20], [492, 30],
];

export function PloughArt({ className = "" }: { className?: string }) {
  return (
    <figure className={`plough ${className}`}>
      <svg viewBox="0 0 520 340" className="h-auto w-full overflow-visible" role="img" aria-labelledby="plough-title">
        <title id="plough-title">
          The seven stars of the Plough, one for each stage of a task: brief, fund, screen, claim, evidence, verdict and settle. The last two
          point to the North Star, where the pay is released.
        </title>

        <g className="text-foreground/25">
          {DUST.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.4 : 0.9} fill="currentColor" />
          ))}
        </g>

        {/* The pointers: from the bowl's lip on to the North Star. */}
        <line
          className="plough-pointer text-primary/45"
          style={{ "--i": 8 } as React.CSSProperties}
          x1={STARS[6].x}
          y1={STARS[6].y - 14}
          x2={POLARIS.x - 1}
          y2={POLARIS.y + 16}
          stroke="currentColor"
          strokeWidth={1.25}
          strokeDasharray="2 6"
          strokeLinecap="round"
        />

        {/* The route, one segment at a time. */}
        <g className="text-primary/70">
          {ROUTE.map(([a, b], i) => (
            <line
              key={`${a}-${b}`}
              className="plough-seg"
              style={{ "--i": i + 0.5 } as React.CSSProperties}
              x1={STARS[a].x}
              y1={STARS[a].y}
              x2={STARS[b].x}
              y2={STARS[b].y}
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          ))}
        </g>

        {STARS.map((star, i) => (
          <g key={star.label} className="plough-star" style={{ "--i": i } as React.CSSProperties}>
            <circle cx={star.x} cy={star.y} r={13} className="fill-primary/12" />
            <g className="text-foreground">
              <Needles x={star.x} y={star.y} r={9} />
            </g>
            <text
              x={star.x + star.dx}
              y={star.y + star.dy}
              textAnchor={star.anchor}
              className="fill-muted-foreground font-mono text-[11px] tracking-[0.14em] uppercase"
            >
              <tspan className="fill-primary">{i + 1}</tspan> {star.label}
            </text>
          </g>
        ))}

        {/* The North Star: where every task is meant to end. */}
        <g className="plough-polaris" style={{ "--i": 9 } as React.CSSProperties}>
          <circle cx={POLARIS.x} cy={POLARIS.y} r={20} className="fill-primary/15" />
          <g className="text-primary">
            <Needles x={POLARIS.x} y={POLARIS.y} r={14} />
          </g>
          <text x={POLARIS.x + 26} y={POLARIS.y + 4} className="fill-foreground text-[13px] font-medium tracking-tight">
            Paid on proof
          </text>
        </g>
      </svg>
    </figure>
  );
}
