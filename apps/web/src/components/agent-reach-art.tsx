import { BorealMark } from "@/components/brand";
import { ClaudeLogo, HermesIcon, McpMark } from "@/components/brand-logos";

// The /agents hero's picture: your agent (Claude, Hermes or any MCP client) hands boreal.work a
// funded brief; boreal.work sends a verified person out (the page's own night land lies behind), and their evidence
// comes back the other way. Hand-built SVG in flat fills, with the agents and the mark laid over it
// in HTML so their logos stay the real files (brand.md). Sized in container units, so it scales as
// one picture from a phone to a wide screen. Motion lives in globals.css ("agent reach").

const W = 560;
const H = 380;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

// Where things sit, in the SVG's units.
const AGENTS = [
  { y: 74, key: "claude" },
  { y: 162, key: "hermes" },
  { y: 250, key: "mcp" },
] as const;
const CHIP_RIGHT = 190;
const DESK = { x: 316, y: 162 };
const PIN = { x: 470, y: 268 };

const OUT = `M${DESK.x + 30} ${DESK.y + 14} C ${DESK.x + 96} ${DESK.y + 24}, ${PIN.x - 8} ${PIN.y - 120}, ${PIN.x} ${PIN.y - 40}`;
const BACK = `M${PIN.x - 22} ${PIN.y - 26} C ${PIN.x - 70} ${PIN.y - 6}, ${DESK.x + 40} ${DESK.y + 120}, ${DESK.x + 4} ${DESK.y + 34}`;

const DUST = [
  [212, 28], [262, 60], [380, 34], [430, 90], [520, 48], [548, 140], [500, 180], [236, 300], [120, 20], [30, 330], [400, 220], [24, 18],
];

export function AgentReachArt({ className = "" }: { className?: string }) {
  return (
    <figure className={`agent-reach @container relative aspect-[56/38] w-full ${className}`}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" aria-hidden>
        <g className="text-foreground/30">
          {DUST.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 0.9 : 1.4} fill="currentColor" />
          ))}
        </g>

        {/* Each agent's line into the desk. */}
        <g className="text-primary/55">
          {AGENTS.map(({ y, key }, i) => (
            <path
              key={key}
              className="reach-line"
              style={{ "--i": i } as React.CSSProperties}
              d={`M${CHIP_RIGHT} ${y} C ${CHIP_RIGHT + 70} ${y}, ${DESK.x - 90} ${DESK.y}, ${DESK.x - 32} ${DESK.y}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
            />
          ))}
        </g>

        {/* Out to the person, and the evidence back. */}
        <path className="reach-line text-primary" style={{ "--i": 3 } as React.CSSProperties} d={OUT} fill="none" stroke="currentColor" strokeWidth={1.75} />
        <path
          className="reach-line text-foreground/45"
          style={{ "--i": 4 } as React.CSSProperties}
          d={BACK}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeDasharray="3 6"
          strokeLinecap="round"
        />

        {/* Travellers: the funded brief going out, the evidence coming back. */}
        <circle className="reach-pulse reach-out text-primary" r={3.5} fill="currentColor" style={{ offsetPath: `path("${OUT}")` }} />
        <circle className="reach-pulse reach-back text-foreground" r={3} fill="currentColor" style={{ offsetPath: `path("${BACK}")` }} />

        <text x={DESK.x + 110} y={DESK.y + 8} className="fill-primary font-mono text-[10px] tracking-[0.14em] uppercase">
          Brief + held pay
        </text>
        <text x={DESK.x + 6} y={DESK.y + 118} className="fill-muted-foreground font-mono text-[10px] tracking-[0.14em] uppercase">
          Evidence
        </text>

        {/* The verified person: a pin on the ridge, with a check. */}
        <g className="reach-pin" style={{ "--i": 5 } as React.CSSProperties}>
          <ellipse cx={PIN.x} cy={PIN.y + 4} rx={16} ry={4} className="fill-primary/25" />
          <path
            d={`M${PIN.x} ${PIN.y} C ${PIN.x - 6} ${PIN.y - 12}, ${PIN.x - 20} ${PIN.y - 22}, ${PIN.x - 20} ${PIN.y - 36} A 20 20 0 1 1 ${PIN.x + 20} ${PIN.y - 36} C ${PIN.x + 20} ${PIN.y - 22}, ${PIN.x + 6} ${PIN.y - 12}, ${PIN.x} ${PIN.y} Z`}
            className="fill-primary"
          />
          <path
            d={`M${PIN.x - 8} ${PIN.y - 37} L${PIN.x - 2} ${PIN.y - 31} L${PIN.x + 9} ${PIN.y - 43}`}
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-primary-foreground"
          />
        </g>
        <text x={PIN.x} y={PIN.y + 28} textAnchor="middle" className="fill-foreground text-[12px] font-medium">
          A verified person
        </text>
      </svg>

      {/* The agents, as their real logos. */}
      {AGENTS.map(({ y, key }, i) => (
        <span
          key={key}
          className="reach-chip absolute left-0 flex h-[11cqw] w-[34cqw] -translate-y-1/2 items-center gap-[1.6cqw] rounded-[2.4cqw] border bg-card px-[3cqw] text-[2.9cqw] whitespace-nowrap font-semibold tracking-tight text-foreground"
          style={{ top: pct(y, H), "--i": i } as React.CSSProperties}
        >
          {key === "claude" && <ClaudeLogo className="h-[3.6cqw]" />}
          {key === "hermes" && (
            <>
              <HermesIcon title="" className="size-[4.4cqw] rounded-[1cqw]" />
              Hermes Agent
            </>
          )}
          {key === "mcp" && (
            <>
              <McpMark title="" className="size-[4.4cqw]" />
              Any MCP client
            </>
          )}
        </span>
      ))}

      {/* boreal.work, in its tile. */}
      <span
        className="reach-chip absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[1.4cqw]"
        style={{ left: pct(DESK.x, W), top: pct(DESK.y, H), "--i": 3 } as React.CSSProperties}
      >
        <span className="grid size-[12cqw] place-items-center rounded-[3cqw] border border-primary/40 bg-card">
          <BorealMark className="size-[7cqw]" />
        </span>
        <span className="text-[2.6cqw] font-semibold tracking-tight whitespace-nowrap text-foreground">boreal.work</span>
      </span>
    </figure>
  );
}
