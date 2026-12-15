"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLayoutEffect, useRef, type CSSProperties } from "react";

import { boot, bootTasks } from "@/components/boot";
import { H as SKY_H, W as SKY_W } from "@/components/boreal-backdrop";
import { INTRO_OFF_ID, introOff } from "@/components/intro";
import { SKY_HORIZON, SKY_TOP } from "@/components/night-land";
import { poleAt, starPoints } from "@/components/night-stars";

/*
 * The home hero's picture: the Plough in three dimensions, each of its seven stars at its real
 * place in space (right ascension, declination and distance from Earth). Seen from Earth the stars
 * make the familiar shape; turned, they come apart: Merak, Phecda, Megrez, Alioth and Mizar travel
 * together about 80 light-years away, while Dubhe (the orange one) and Alkaid lie well behind.
 *
 * The opening (components/intro.ts) plays each time the home page loads, before the words arrive,
 * and holds nearly all the motion:
 *   1. the night sky turns slowly about the pole star, as a star map does, and the Plough lights
 *      up where it really is in it while its lines draw in;
 *   2. the turn runs back, and the Plough flies into the hero, still as seen from Earth, while the
 *      sky's other stars lift off and stream after it to become the stars around the model (the
 *      backdrop gives them up: data-stars-taken on <html>, globals.css);
 *   3. the model turns to its resting view and the floor grid comes up under it. Then the header
 *      and the hero's words come in.
 * Meanwhile it does the loading the page needs (components/boot.ts: the fonts, the aurora's first
 * frame, the next pages, the pictures), says so in one quiet line, and lets the words in only when
 * that is done (or a short while after the picture is ready, on a slow network).
 * Each star is a step of a task. After the opening a slow tour walks the steps: one star at a
 * time lights up, the path to it brightens, and its card opens beside it, set in the model's space
 * (it turns with the model). Pointing at or focusing a star takes over from the tour.
 * The model itself barely moves: a drift of a few degrees, a lean toward the pointer, the stars'
 * scintillation. It isn't turned by hand: pointing at a star (or tapping it) opens its step.
 * Under reduced motion there is no opening and no drift, and the tour steps without animating.
 * A card's leader is bent: from the star it runs out on a slant, then straight up (or down) into
 * the card, ending in a dot; the work map's cards are joined to their stars the same way.
 *
 * Frames are drawn by setting attributes directly, not through React state. The resting view is
 * rendered on the server, rounded so the browser computes the same numbers.
 */

/** A four-pointed star: two needles crossed, the long one upright. The brand's star, for charts. */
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

const RAD = Math.PI / 180;
const W = 800;
const H = 480;
// The figure's middle: turned to its resting view it stands tall (Dubhe lies well behind and
// rises), so the centre sits low enough to keep it all in the middle of the box.
const CX = 440;
const CY = 292;
/** Pixels per light-year at the model's centre. */
const K = 11;

type V3 = [number, number, number];
type Body = { ra: number; dec: number; ly: number; mag: number; tint: "warm" | "white" | "blue"; sky: number };

// Right ascension (hours), declination (degrees), distance (light-years), magnitude, colour, and
// the star's index in the backdrop's catalogue (night-stars.ts).
const PLOUGH: Body[] = [
  { ra: 11.062, dec: 61.751, ly: 123.6, mag: 1.79, tint: "warm", sky: 0 }, // Dubhe, an orange giant
  { ra: 11.031, dec: 56.382, ly: 79.7, mag: 2.37, tint: "white", sky: 1 }, // Merak
  { ra: 11.897, dec: 53.695, ly: 83.2, mag: 2.44, tint: "white", sky: 2 }, // Phecda
  { ra: 12.257, dec: 57.033, ly: 80.5, mag: 3.31, tint: "white", sky: 3 }, // Megrez
  { ra: 12.9, dec: 55.96, ly: 82.6, mag: 1.77, tint: "white", sky: 4 }, // Alioth
  { ra: 13.399, dec: 54.925, ly: 82.9, mag: 2.27, tint: "white", sky: 5 }, // Mizar
  { ra: 13.792, dec: 49.313, ly: 103.9, mag: 1.86, tint: "blue", sky: 7 }, // Alkaid, hot and blue
];
const ALCOR: Body = { ra: 13.42, dec: 54.988, ly: 81.7, mag: 3.99, tint: "white", sky: 6 };
const LINES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]];
/** The order the opening traces the figure: down the handle from Alkaid, round the bowl to
 *  Dubhe, and closing the bowl back to Megrez. Each is [from, to]. */
const TRACE: [number, number][] = [[6, 5], [5, 4], [4, 3], [3, 2], [2, 1], [1, 0], [0, 3]];
const TRACE_MS = 140; // 7 lines from T.lines: done by 1330 ms, before the sky turns back
const TRACE_OF = LINES.map(([a, b]) => {
  const k = TRACE.findIndex(([f, t]) => (f === a && t === b) || (f === b && t === a));
  return { k, flip: TRACE[k][0] === b };
});
/** When the trace reaches each star (ms after T.lines); Alcor lights with Mizar, its neighbour. */
const ARRIVE = [...PLOUGH, ALCOR].map((_, i) => {
  const star = i === 7 ? 5 : i;
  if (star === TRACE[0][0]) return 0;
  return (TRACE.findIndex(([, to]) => to === star) + 1) * TRACE_MS;
});
/** How long a star takes to glow up once the trace reaches it. */
const GLOW_MS = 700;
const TINT = { warm: "#ffd2a1", white: "#e6eeff", blue: "#c2d4ff" };

/** The steps, one to a star, from the end of the handle (Alkaid) to the lip of the bowl (Dubhe).
 *  A card hangs at `off` from its star, in light-years in the model's space, and `ax`/`ay` say
 *  which point of the card meets that spot (as a share of the card's own size). */
type Step = { star: number; title: string; line: string; off: V3; ax: number; ay: number };
// Up and to the right of its star, the card's foot near its left corner; Evidence's hangs below.
const UP: V3 = [4.5, 6.5, 0];
const STEPS: Step[] = [
  { star: 6, title: "Brief", line: "Say what counts as done", off: UP, ax: -12, ay: -100 },
  { star: 5, title: "Fund", line: "The pay is held up front", off: UP, ax: -12, ay: -100 },
  { star: 4, title: "Screen", line: "Checked against the rulebook", off: UP, ax: -12, ay: -100 },
  { star: 3, title: "Claim", line: "A verified person takes it", off: UP, ax: -12, ay: -100 },
  { star: 2, title: "Evidence", line: "They go and see for you", off: [4.5, -6.5, 0], ax: -12, ay: 0 },
  { star: 1, title: "Verdict", line: "Judged on the evidence", off: UP, ax: -12, ay: -100 },
  // The lip of the bowl stands highest: its card opens out to its left, level with it.
  { star: 0, title: "Paid", line: "Released when it passes", off: [-6, -1, 0], ax: -100, ay: -50 },
];
const STEP_OF = new Map(STEPS.map((s, i) => [s.star, i]));
/** Lines on the path from the first step to step `k`: those joining consecutive steps. */
const walked = ([a, b]: [number, number], k: number) => {
  const i = STEP_OF.get(a)!;
  const j = STEP_OF.get(b)!;
  return Math.abs(i - j) === 1 && Math.max(i, j) <= k;
};

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const inSpace = (b: Body): V3 => {
  const a = b.ra * 15 * RAD;
  const d = b.dec * RAD;
  return [b.ly * Math.cos(d) * Math.cos(a), b.ly * Math.cos(d) * Math.sin(a), b.ly * Math.sin(d)];
};

// The model's frame: depth runs from Earth through the figure's centre, up is celestial north,
// right is west (as it is when you face these stars with north up).
const RAW = PLOUGH.map(inSpace);
const CENTRE = RAW.reduce<V3>((c, p) => [c[0] + p[0] / 7, c[1] + p[1] / 7, c[2] + p[2] / 7], [0, 0, 0]);
const DIST = Math.hypot(...CENTRE);
const FWD = unit(CENTRE);
const NORTH = unit(sub([0, 0, 1], [FWD[0] * FWD[2], FWD[1] * FWD[2], FWD[2] * FWD[2]]));
const RIGHT = unit([FWD[1], -FWD[0], 0]);
const toModel = (p: V3): V3 => {
  const q = sub(p, CENTRE);
  return [dot(q, RIGHT), dot(q, NORTH), dot(q, FWD)];
};
const STARS = [...PLOUGH, ALCOR].map((b) => ({ ...b, at: toModel(inSpace(b)) }));
const FLOOR = Math.min(...STARS.map((s) => s.at[1])) - 7;

// Other stars through the same volume: on the opening, the sky's own stars fly in to be these.
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const FIELD: { at: V3; b: number; tint: string }[] = (() => {
  const rand = seeded(4021);
  return Array.from({ length: 300 }, () => {
    const z = rand() * 2 - 1;
    const t = rand() * Math.PI * 2;
    const r = 58 * Math.cbrt(rand());
    const s = Math.sqrt(1 - z * z);
    const tint = rand();
    return {
      at: [r * s * Math.cos(t), r * z * 0.7, r * s * Math.sin(t)] as V3,
      b: 0.2 + rand() ** 3 * 0.8,
      tint: tint < 0.12 ? TINT.warm : tint < 0.3 ? TINT.blue : "#dfe8ff",
    };
  });
})();

type View = { yaw: number; pitch: number };
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Where a model point lands on screen, and how near it is (1 at the centre's depth). */
function project([x, y, z]: V3, { yaw, pitch }: View) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y2 = y * cp + z1 * sp;
  const z2 = -y * sp + z1 * cp;
  // From Earth the camera is where Earth is; turned away, it pulls back (a slow dolly) so the
  // near stars don't balloon. The centre keeps its size throughout.
  const d = DIST + 80 * smooth(Math.min(1, Math.hypot(yaw, pitch) / (45 * RAD)));
  const near = d / Math.max(z2 + d, 8);
  return { x: CX + x1 * K * near, y: CY - y2 * K * near, near };
}

/** Where the model rests once the page is up: turned, so the depth shows, and drifting a little. */
const REST: View = { yaw: -28 * RAD, pitch: 14 * RAD };
function rest(t: number): View {
  return {
    yaw: REST.yaw + 3.5 * RAD * Math.sin((t / 26) * Math.PI * 2),
    pitch: REST.pitch + 1.5 * RAD * Math.sin((t / 37) * Math.PI * 2),
  };
}

// The opening, in milliseconds from its start.
const T = {
  light: 200, // the Plough as the sky shows it; each star glows up as the trace reaches it
  lines: 350, // its lines are traced, one after the next, while the sky turns
  back: 1650, // the sky turns back the other way, as everything gathers into the hero
  backFor: 1900,
  zoom: 1750, // the Plough flies into the hero (each star a beat after the last)
  field: 1600, // the sky's stars lift off, nearest the hero first, over `spread`
  spread: 1300,
  turn: 3000, // the model turns from Earth's view to its resting view
  turnFor: 1600,
  end: 4700,
  /** On a slow network, the longest the words wait for the loading after the picture is ready. */
  wait: 2200,
};
/** The tour: how long each step holds, and how long it waits after the pointer leaves. */
const STEP_MS = 2800;
const RESUME_MS = 1800;

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const half = (n: number) => Math.round(n * 2) / 2;
const starR = (mag: number) => 3.5 * 10 ** (-0.16 * (mag - 1.8));
/** Stars far out from the middle fade, so the field has no edge. */
const edge = (x: number, y: number) => 1 - smooth(clamp((Math.hypot(x - CX, (y - CY) * 1.3) - 250) / 240, 0, 1));

type Pt = { x: number; y: number; scale: number; r: number };

/** Everything one frame needs, computed the same way on the server and in the browser. */
function frame(view: View) {
  const stars = STARS.map((s) => {
    const p = project(s.at, view);
    const f = project([s.at[0], FLOOR, s.at[2]], view);
    const scale = clamp(p.near, 0.55, 1.8);
    return { x: p.x, y: p.y, scale, r: starR(s.mag) * scale, fx: f.x, fy: f.y };
  });
  const field = FIELD.map((s) => {
    const p = project(s.at, view);
    return { x: p.x, y: p.y, r: clamp(p.near, 0.5, 2) * (0.55 + s.b * 1.1), o: (0.22 + s.b * 0.6) * edge(p.x, p.y) };
  });
  // Each card's spot in the model's space, projected; the card turns with the model.
  const cards = STEPS.map((step) => {
    const p = project(add(STARS[step.star].at, step.off), view);
    return { x: p.x, y: p.y, near: clamp(p.near, 0.7, 1.3) };
  });
  // The floor shows as the model turns away from Earth, and is gone when seen from Earth.
  const away = smooth(Math.min(1, Math.hypot(view.yaw, view.pitch) / (16 * RAD)));
  return { stars, field, cards, away };
}

/** A line between two points, stopping short of each so the stars stay clear. */
function span(a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ga = Math.min(a.r * 2.6 + 3, len * 0.3);
  const gb = Math.min(b.r, len * 0.3);
  return [a.x + (dx * ga) / len, a.y + (dy * ga) / len, b.x - (dx * gb) / len, b.y - (dy * gb) / len].map(r1);
}
/** How far out from a lit star its rings reach: a leader starts there. */
const RING = 16;
/** A card's leader: out from the star's ring on a slant, then straight into the card's edge. */
function lead(s: { x: number; y: number }, c: { x: number; y: number }) {
  const dx = c.x - s.x;
  const dy = c.y - s.y;
  const leg = Math.min(Math.abs(dx), Math.abs(dy) * 0.7);
  const ex = c.x;
  const ey = s.y + Math.sign(dy) * leg;
  const len = Math.hypot(ex - s.x, ey - s.y) || 1;
  const sx = s.x + ((ex - s.x) * RING) / len;
  const sy = s.y + ((ey - s.y) * RING) / len;
  return { d: `M${r1(sx)} ${r1(sy)}L${r1(ex)} ${r1(ey)}L${r1(c.x)} ${r1(c.y)}`, x: r1(c.x), y: r1(c.y) };
}

const starAt = (s: Pt) => `translate(${r1(s.x)} ${r1(s.y)}) scale(${r3(s.scale)})`;
const dropFrom = (s: Pt) => r1(s.y + s.r * 1.6);
const numAt = (s: Pt) => ({ x: r1(s.x + s.r * 2.2 + 5), y: r1(s.y - s.r * 2.2 - 3) });
/** The card's CSS placement: its anchor at the projected spot, sized by nearness, always facing
 *  the screen (it moves through the model's space but is never turned with it). */
const cardStyle = (c: { x: number; y: number; near: number }, step: Step) => ({
  left: `${r3((c.x / W) * 100)}%`,
  top: `${r3((c.y / H) * 100)}%`,
  transform: `translate(${step.ax}%, ${step.ay}%) scale(${r3(c.near)})`,
  transformOrigin: `${-step.ax}% ${-step.ay}%`,
});

const FIRST = frame(REST);
const SCINT = STARS.map((_, i) => ({ "--t": `${(2.1 + ((i * 0.37) % 1.3)).toFixed(2)}s`, "--d": `${(-i * 0.61).toFixed(2)}s` }) as CSSProperties);

/** Where things start on the opening, in the model's units: the sky's stars, where they are drawn. */
type Opening = {
  start: number;
  /** The pole star, in the model's units: the sky turns about it. */
  pole: { x: number; y: number };
  /** The sky's own turning, on the compositor; the model's copies of its stars turn the same. */
  spin: Animation | null;
  plough: { x: number; y: number; s: number }[];
  field: ({ x: number; y: number; r: number; o: number; at: number } | null)[];
};

/** Find where the backdrop draws its stars and line them up with the model's. Null when the sky
 *  isn't there to take them from. */
function opening(root: SVGSVGElement): Opening | null {
  const sky = document.querySelector<SVGGElement>('.sky-stars[data-sky="live"]')?.ownerSVGElement;
  const from = sky?.getScreenCTM();
  const mine = root.getScreenCTM();
  const to = mine?.inverse();
  if (!sky || !from || !mine || !to) return null;
  const k = from.a * to.a;
  const place = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(from).matrixTransform(to);
  const onScreen = (x: number, y: number) => {
    const p = new DOMPoint(x, y).matrixTransform(from);
    return p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight;
  };
  const points = starPoints(SKY_W, SKY_H, SKY_HORIZON, SKY_TOP);
  const byIndex = new Map(points.map((p) => [p.i, p]));

  const plough = STARS.map((s) => {
    const p = byIndex.get(s.sky);
    if (!p || !onScreen(p.x, p.y)) return { x: CX + s.at[0] * 3, y: CY - 160 - s.at[1] * 3, s: 0.2 };
    const q = place(p.x, p.y);
    return { x: q.x, y: q.y, s: Math.max((p.r * k) / starR(s.mag), 0.12) };
  });

  // The sky turns about the pole star while the figure is traced, then back as it is gathered in.
  // The backdrop's layer is turned on the compositor (keyframes sampled from skyTurn, so the
  // model's copies of its stars, turned by the same function each frame, stay on top of it).
  const poleSky = poleAt(SKY_W, SKY_H, SKY_HORIZON);
  const pole = place(poleSky.x, poleSky.y);
  const start = performance.now();
  let spin: Animation | null = null;
  const layer = document.querySelector<HTMLElement>("[data-sky-turn]");
  if (layer?.animate) {
    const box = layer.getBoundingClientRect();
    const at = new DOMPoint(poleSky.x, poleSky.y).matrixTransform(from);
    layer.style.transformOrigin = `${r1(at.x - box.left)}px ${r1(at.y - box.top)}px`;
    const n = 48;
    const span = T.back + T.backFor;
    spin = layer.animate(
      Array.from({ length: n + 1 }, (_, i) => ({ rotate: `${r3(skyTurn((i / n) * span))}deg` })),
      { duration: span, fill: "none" },
    );
  }

  // The brighter stars on screen, nearest the hero first, become the field's brighter stars.
  const centre = new DOMPoint(CX, CY).matrixTransform(mine);
  const sources = points
    .filter((p) => p.i > 7 && p.opacity >= 0.26 && onScreen(p.x, p.y))
    .map((p) => {
      const q = place(p.x, p.y);
      const s = new DOMPoint(p.x, p.y).matrixTransform(from);
      return { x: q.x, y: q.y, r: Math.max(p.r * k, 0.4), o: p.opacity, d: Math.hypot(s.x - centre.x, s.y - centre.y) };
    })
    .sort((a, b) => b.o - a.o)
    .slice(0, FIELD.length);
  const farthest = Math.max(1, ...sources.map((s) => s.d));
  const order = FIELD.map((_, i) => i).sort((a, b) => FIELD[b].b - FIELD[a].b);
  const field: Opening["field"] = FIELD.map(() => null);
  sources.forEach((s, n) => {
    field[order[n]] = { x: s.x, y: s.y, r: s.r, o: s.o, at: T.field + (s.d / farthest) * T.spread + (n % 7) * 24 };
  });
  return { start, pole, spin, plough, field };
}

/** How far the sky has turned (degrees, on screen) t ms into the opening: the way the night turns,
 *  anticlockwise about the pole as you face north, easing in and out; then back again. */
const TURN_DEG = 5;
function skyTurn(t: number) {
  if (t <= 0) return 0;
  if (t < T.back) return -TURN_DEG * (1 - Math.cos((Math.PI * t) / T.back)) * 0.5;
  const u = clamp((t - T.back) / T.backFor, 0, 1);
  return -TURN_DEG * (1 + Math.cos(Math.PI * u)) * 0.5;
}
/** A point of the sky, turned with it about the pole. */
function turned(o: Opening, p: { x: number; y: number }, t: number) {
  const a = skyTurn(t) * RAD;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const dx = p.x - o.pole.x;
  const dy = p.y - o.pole.y;
  return { x: o.pole.x + dx * c - dy * s, y: o.pole.y + dx * s + dy * c };
}

/** A curve from a to b, bowed upward, eased: where something is at progress t. */
function fly(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 - Math.hypot(b.x - a.x, b.y - a.y) * 0.16;
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
}

export function PloughArt({ className = "" }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // A layout effect: on a visit back to the home page it decides, before the first paint, whether
  // the opening plays, so the header is never seen and then hidden (data-hold, globals.css).
  useLayoutEffect(() => {
    const root = svg.current;
    const box = wrap.current;
    if (!root || !box) return;
    const all = <T extends Element>(sel: string, from: ParentNode = root) => Array.from(from.querySelectorAll<T>(sel));
    const starEls = all<SVGGElement>("[data-star]");
    const glowEls = starEls.map((el) => all<SVGElement>("[data-glow]", el));
    const lineEls = all<SVGLineElement>("[data-line]");
    const dropEls = all<SVGLineElement>("[data-drop]");
    const footEls = all<SVGCircleElement>("[data-foot]");
    const fieldEls = all<SVGCircleElement>("[data-field]");
    const leadEls = all<SVGGElement>("[data-lead]");
    const leadPaths = leadEls.map((el) => el.querySelector("path")!);
    const leadDots = leadEls.map((el) => el.querySelector("circle")!);
    const numEls = all<SVGTextElement>("[data-num]");
    const hitEls = all<SVGCircleElement>("[data-hit]");
    const cardEls = all<HTMLElement>("[data-card]", box);
    const floor = root.querySelector<SVGGElement>("[data-floor]");
    const lines = root.querySelector<SVGGElement>("[data-lines]");
    const tracer = root.querySelector<SVGGElement>("[data-tracer]");
    const marker = root.querySelector<SVGGElement>("[data-marker]");
    const status = box.querySelector<HTMLElement>("[data-boot]");
    if (!floor || !lines || !tracer || !marker || !status) return;
    // Only what changed is written: at rest most values hold from frame to frame, and the field's
    // few hundred stars would otherwise restyle every frame.
    const written = new WeakMap<Element, Record<string, string>>();
    const set = (el: Element, attrs: Record<string, number | string>) => {
      let had = written.get(el);
      if (!had) written.set(el, (had = {}));
      for (const k in attrs) {
        const v = String(attrs[k]);
        if (had[k] === v) continue;
        had[k] = v;
        el.setAttribute(k, v);
      }
    };
    const flag = (el: Element, name: string, on: boolean) => (on ? el.setAttribute(name, "") : el.removeAttribute(name));
    const html = document.documentElement;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let clock = 0;
    let lean: View = { yaw: 0, pitch: 0 };
    let leanTo: View = { yaw: 0, pitch: 0 };
    let visible = true;
    let raf = 0;
    let last = performance.now();

    // The step that is lit: the tour's, or the one under the pointer or focus.
    let active = -1;
    let mark = { x: -1e9, y: 0, t: 0 };
    let held = false;
    let heldUntil = 0;
    let stepAt = 0;
    const capNum = box.querySelector<HTMLElement>("[data-cap-num]");
    const capTitle = box.querySelector<HTMLElement>("[data-cap-title]");
    const capLine = box.querySelector<HTMLElement>("[data-cap-line]");
    const light = (k: number) => {
      active = k;
      cardEls.forEach((el, i) => flag(el, "data-on", i === k));
      leadEls.forEach((el, i) => flag(el, "data-on", i === k));
      numEls.forEach((el, i) => flag(el, "data-on", i === k));
      lineEls.forEach((el, i) => flag(el, "data-walked", k >= 0 && walked(LINES[i], k)));
      flag(marker, "data-on", k >= 0);
      flag(box, "data-focus", k >= 0);
      // On phones the lit step shows as a caption under the picture (the cards would be too small).
      if (k >= 0 && capNum && capTitle && capLine) {
        capNum.textContent = `0${k + 1}`;
        capTitle.textContent = STEPS[k].title;
        capLine.textContent = STEPS[k].line;
      }
    };

    // Ready first: until then the stage's fallback entrance (globals.css, .intro-stage) holds it
    // 10px low, and the opening below measures where the sky's stars fall on it.
    box.dataset.ready = "";

    // Nothing lit to start with: coming back to the home page can reuse the last visit's elements,
    // still marked with the step that was lit then.
    light(-1);
    delete box.dataset.settled;

    // The opening plays each time the page loads at its top, on a screen that shows the model.
    let intro: Opening | null = null;
    const shown = root.getClientRects().length > 0;
    // The opening is for wide screens: on a phone the page comes up at once and the sky keeps its stars.
    const wide = window.matchMedia("(min-width: 64rem)").matches;
    if (shown && wide && !still.matches && scrollY < 40) {
      // A visit earlier in this tab left the page shown; the opening hides it again first.
      document.getElementById(INTRO_OFF_ID)?.remove();
      intro = opening(root);
    }
    // The header and the hero's words wait for the opening only while it plays (data-hold on this
    // stage, globals.css); without one they come in at once.
    if (intro) box.dataset.hold = "";
    else {
      delete box.dataset.hold;
      introOff();
      box.dataset.settled = "";
    }
    // The sky gives up the stars the model is made of while the hero is in view, and has them back
    // once it has gone (after the slide turn, so the sky isn't repainted while it moves).
    const takes = shown && wide;
    if (takes) html.dataset.starsTaken = "";
    let giveBack = 0;

    // The loading the page needs, done while the opening plays (and quietly when it doesn't).
    let booted = false;
    const bar = status.querySelector<HTMLElement>("[data-bar]");
    let loaded = 0;
    let shownLoad = 0;
    // html[data-booting] hides the deck's rail meanwhile: a flag on the root, not a :has() rule
    // on [data-on], which every lit step would make the browser restyle the whole page for.
    if (intro) {
      status.dataset.on = "";
      html.dataset.booting = "";
    }
    void boot(bootTasks((href) => router.prefetch(href)), (share) => {
      // The opening's own loop draws the line; nothing to wake here.
      loaded = share;
    }).then(() => {
      booted = true;
      wake();
    });

    const finish = () => {
      if (!intro) return;
      intro.spin?.cancel();
      intro = null;
      delete status.dataset.on;
      delete html.dataset.booting;
      // Played through, the header and words are already coming in: let them finish. Skipped
      // before that, show them at once.
      if (!("introReveal" in html.dataset)) {
        html.dataset.introReveal = "";
        introOff();
      }
      box.dataset.settled = "";
      stepAt = performance.now() + 600;
      wake();
    };

    const draw = (view: View, now: number) => {
      const f = frame(view);
      const t = intro ? now - intro.start : Infinity;
      const stars: Pt[] = f.stars.map((s, i) => {
        if (!intro) return s;
        // Light up where it is in the sky, then fly into the model, a beat after the last.
        const sky = intro.plough[i];
        const from = turned(intro, sky, t);
        const lit = lerp(sky.s, Math.max(sky.s * 2.2, 0.32), smooth(clamp((t - T.lines - ARRIVE[i]) / GLOW_MS, 0, 1)));
        const go = inOut(clamp((t - T.zoom - i * 50) / 1300, 0, 1));
        const p = fly(from, s, go);
        const scale = lerp(lit, s.scale, go);
        return { x: p.x, y: p.y, scale, r: starR(STARS[i].mag) * scale };
      });
      // On the opening each star's halo and spikes come up from nothing as the trace reaches it,
      // so the first frame is the sky's own points of light and the glow follows the pen.
      glowEls.forEach((els, i) => {
        const glow = intro ? String(r3(smooth(clamp((t - T.lines - ARRIVE[i]) / GLOW_MS, 0, 1)))) : "1";
        els.forEach((el) => el.setAttribute("opacity", glow));
      });
      stars.forEach((s, i) => {
        starEls[i].setAttribute("transform", starAt(s));
        if (i < 7) {
          set(dropEls[i], { x1: r1(s.x), y1: dropFrom(s), x2: r1(f.stars[i].fx), y2: r1(f.stars[i].fy) });
          set(footEls[i], { cx: r1(f.stars[i].fx), cy: r1(f.stars[i].fy) });
        }
      });
      // On the opening the figure is traced, one line after the next, with a point of light at
      // the pen; afterwards the lines are simply there.
      const pen = { x: 0, y: 0, on: false };
      LINES.forEach(([a, b], i) => {
        const { k, flip } = TRACE_OF[i];
        const [ax, ay, bx, by] = flip ? span(stars[b], stars[a]) : span(stars[a], stars[b]);
        const u = intro ? clamp((t - T.lines - k * TRACE_MS) / TRACE_MS, 0, 1) : 1;
        const d = 1 - (1 - u) ** 2;
        const ex = lerp(ax, bx, d);
        const ey = lerp(ay, by, d);
        if (u > 0 && u < 1) Object.assign(pen, { x: ex, y: ey, on: true });
        set(lineEls[i], { x1: r1(ax), y1: r1(ay), x2: r1(ex), y2: r1(ey), opacity: u > 0 ? 1 : 0 });
      });
      if (pen.on) set(tracer, { transform: `translate(${r1(pen.x)} ${r1(pen.y)})`, opacity: 1 });
      else tracer.setAttribute("opacity", "0");
      f.field.forEach((p, i) => {
        const src = intro?.field[i];
        if (intro && src) {
          const go = inOut(clamp((t - src.at) / 1100, 0, 1));
          const q = fly(turned(intro, src, t), p, go);
          set(fieldEls[i], { cx: r1(q.x), cy: r1(q.y), r: r3(lerp(src.r, p.r, go)), opacity: r3(lerp(src.o, p.o, go)) });
        } else {
          const o = intro ? p.o * smooth(clamp((t - T.turn) / 900, 0, 1)) : p.o;
          // To half a unit: the field's faint dots move too slowly to show finer steps, and each
          // step is a write.
          set(fieldEls[i], { cx: half(p.x), cy: half(p.y), r: r3(p.r), opacity: r3(o) });
        }
      });
      floor.setAttribute("opacity", String(r3(f.away)));
      STEPS.forEach((step, i) => {
        const s = stars[step.star];
        const c = f.cards[i];
        const l = lead(s, c);
        set(leadPaths[i], { d: l.d });
        set(leadDots[i], { cx: l.x, cy: l.y });
        set(numEls[i], numAt(s));
        set(hitEls[i], { cx: r1(s.x), cy: r1(s.y) });
        Object.assign(cardEls[i].style, cardStyle(c, step));
      });
      if (active >= 0) {
        // The ring glides from one star to the next rather than jumping.
        const to = stars[STEPS[active].star];
        const k = mark.x < -1e8 ? 1 : 1 - Math.exp(-(now - mark.t) / 140);
        mark = { x: lerp(mark.x, to.x, k), y: lerp(mark.y, to.y, k), t: now };
        marker.setAttribute("transform", `translate(${r1(mark.x)} ${r1(mark.y)})`);
      }
    };

    let drawn = 0;
    // While the page moves it holds still: a redrawn SVG is repainted whole, which a slide turn
    // can't afford; held, the browser just moves its layer.
    // Its twinkles pause too (globals.css: data-moving): any change inside the SVG repaints it all.
    let movedAt = -1e9;
    let still_ = 0;
    const onScroll = () => {
      movedAt = performance.now();
      if (!("moving" in box.dataset)) box.dataset.moving = "";
      clearTimeout(still_);
      still_ = window.setTimeout(() => delete box.dataset.moving, 220);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const tick = (now: number) => {
      if (!intro && now - movedAt < 160) {
        raf = visible && !document.hidden ? requestAnimationFrame(tick) : 0;
        last = now;
        return;
      }
      // Turning slowly on its own, 30 frames a second is enough; the opening and a hand on it get
      // every frame.
      if (!intro && !held && now - drawn < 31) {
        raf = visible && !document.hidden ? requestAnimationFrame(tick) : 0;
        return;
      }
      drawn = now;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (intro && shownLoad < 0.9995) {
        // The progress line eases toward what has really loaded.
        shownLoad += (loaded - shownLoad) * (1 - Math.exp(-dt / 0.25));
        if (loaded >= 1 && shownLoad > 0.995) shownLoad = 1;
        if (bar) bar.style.scale = `${r3(shownLoad)} 1`;
      }
      const calm = still.matches;
      let view: View;
      if (intro) {
        const t = now - intro.start;
        // The words wait for the loading, but not for long.
        const ready = booted || t >= T.end + T.wait;
        if (t >= T.end && ready) {
          finish();
          view = rest(0);
        } else {
          // As the model comes to rest, the header and the words come in.
          if (t >= T.turn + T.turnFor - 500 && ready) html.dataset.introReveal = "";
          const k = inOut(clamp((t - T.turn) / T.turnFor, 0, 1));
          const r = rest(0);
          view = { yaw: r.yaw * k, pitch: r.pitch * k };
        }
      } else {
        if (!calm) clock += dt;
        const ease = 1 - Math.exp(-dt / 0.6);
        lean = { yaw: lean.yaw + (leanTo.yaw - lean.yaw) * ease, pitch: lean.pitch + (leanTo.pitch - lean.pitch) * ease };
        const base = calm ? REST : rest(clock);
        view = { yaw: base.yaw + lean.yaw, pitch: base.pitch + lean.pitch };
        // The tour: the next step, unless someone is pointing at one.
        if (!held && now >= heldUntil && now >= stepAt) {
          light((active + 1) % STEPS.length);
          stepAt = now + STEP_MS;
        }
      }
      draw(view, now);
      raf = visible && !document.hidden ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (!raf && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    if (intro) draw({ yaw: 0, pitch: 0 }, performance.now());

    // It runs while the hero is mostly on screen: once a slide turn has taken most of it away, it
    // stops where it is.
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting && e.intersectionRatio >= 0.3;
        clearTimeout(giveBack);
        if (takes && visible) html.dataset.starsTaken = "";
        else if (takes && !e.isIntersecting) giveBack = window.setTimeout(() => delete html.dataset.starsTaken, 1400);
        wake();
      },
      { threshold: [0, 0.3] },
    );
    io.observe(root);
    document.addEventListener("visibilitychange", wake);

    // The pointer leans the model toward it, a few degrees; that is all the hand does to it.
    const move = (e: PointerEvent) => {
      if (intro || e.pointerType !== "mouse") return;
      const b = root.getBoundingClientRect();
      leanTo = { yaw: ((e.clientX - b.left) / b.width - 0.5) * 8 * RAD, pitch: ((e.clientY - b.top) / b.height - 0.5) * 5 * RAD };
      wake();
    };
    const leave = () => {
      leanTo = { yaw: 0, pitch: 0 };
      wake();
    };

    // Pointing at or focusing a star opens its step and holds the tour there.
    const hold = (k: number) => {
      if (intro) return;
      held = true;
      light(k);
      wake();
    };
    const release = () => {
      held = false;
      heldUntil = performance.now() + RESUME_MS;
      stepAt = heldUntil;
    };
    // The caption's buttons step through by hand, then the tour carries on a while later.
    const stepBy = (d: number) => {
      if (intro) return;
      light((Math.max(active, 0) + d + STEPS.length) % STEPS.length);
      heldUntil = performance.now() + STEP_MS * 2;
      stepAt = heldUntil;
      wake();
    };
    const prev = () => stepBy(-1);
    const next = () => stepBy(1);
    const prevEl = box.querySelector("[data-step-prev]");
    const nextEl = box.querySelector("[data-step-next]");
    prevEl?.addEventListener("click", prev);
    nextEl?.addEventListener("click", next);

    // A tap (or click) opens its step too, and keeps it a while; the tour then carries on.
    const pick = (k: number) => {
      if (intro) return;
      light(k);
      heldUntil = performance.now() + STEP_MS * 2;
      stepAt = heldUntil;
      wake();
    };
    const unhooks = hitEls.map((el, k) => {
      const on = (e: Event) => (e as PointerEvent).pointerType === "touch" || hold(k);
      const focus = () => hold(k);
      const tap = () => pick(k);
      const key = (e: KeyboardEvent) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        pick(k);
      };
      el.addEventListener("pointerenter", on);
      el.addEventListener("focus", focus);
      el.addEventListener("pointerleave", release);
      el.addEventListener("blur", release);
      el.addEventListener("click", tap);
      el.addEventListener("keydown", key);
      return () => {
        el.removeEventListener("pointerenter", on);
        el.removeEventListener("focus", focus);
        el.removeEventListener("pointerleave", release);
        el.removeEventListener("blur", release);
        el.removeEventListener("click", tap);
        el.removeEventListener("keydown", key);
      };
    });

    // Any click, key or scroll during the opening skips to the end of it.
    const skip = () => finish();
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", leave);
    window.addEventListener("pointerdown", skip, true);
    window.addEventListener("keydown", skip, true);
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("touchmove", skip, { passive: true });
    still.addEventListener("change", wake);
    if (!intro) stepAt = performance.now() + 400;
    wake();
    return () => {
      cancelAnimationFrame(raf);
      intro?.spin?.cancel();
      delete html.dataset.booting;
      window.removeEventListener("scroll", onScroll);
      clearTimeout(still_);
      io.disconnect();
      unhooks.forEach((u) => u());
      prevEl?.removeEventListener("click", prev);
      nextEl?.removeEventListener("click", next);
      clearTimeout(giveBack);
      delete html.dataset.starsTaken;
      delete html.dataset.introReveal;
      delete box.dataset.hold;
      document.removeEventListener("visibilitychange", wake);
      still.removeEventListener("change", wake);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      window.removeEventListener("pointerdown", skip, true);
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("touchmove", skip);
    };
  }, [router]);

  const f = FIRST;
  return (
    // data-hold: rendered on, so the server's page holds the header for the opening; the effect
    // takes it off at once when the opening doesn't play.
    <div ref={wrap} data-hold="" className={`plough-stage intro-stage relative size-full ${className}`}>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        overflow="visible"
        role="group"
        aria-label="The seven stars of the Plough in three dimensions, at their real distances from Earth. Each star is a step of a task."
        className="plough-3d absolute inset-0 size-full select-none"
      >
        <defs>
          {(["warm", "white", "blue"] as const).map((t) => (
            <radialGradient key={t} id={`plough-halo-${t}`}>
              <stop offset="0%" stopColor={TINT[t]} stopOpacity="0.75" />
              <stop offset="16%" stopColor={TINT[t]} stopOpacity="0.3" />
              <stop offset="42%" stopColor={TINT[t]} stopOpacity="0.08" />
              <stop offset="100%" stopColor={TINT[t]} stopOpacity="0" />
            </radialGradient>
          ))}
          <linearGradient id="plough-spike-v" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" />
            <stop offset="50%" stopColor="#fff" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="plough-spike-h" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="0" />
            <stop offset="50%" stopColor="#fff" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          {/* The floor thins out toward its edge, so it never ends at a hard line. */}
          <radialGradient id="plough-fade" gradientUnits="userSpaceOnUse" cx={CX} cy={CY + 40} r={430}>
            <stop offset="50%" stopColor="#fff" />
            <stop offset="100%" stopColor="#000" />
          </radialGradient>
          <mask id="plough-mask" maskUnits="userSpaceOnUse" x={-200} y={-200} width={W + 400} height={H + 400}>
            <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="url(#plough-fade)" />
          </mask>
        </defs>

        {/* The floor: each star's drop line down to a common level, so the depths read. No grid:
            rings would cut across the trees in front. */}
        <g mask="url(#plough-mask)" aria-hidden>
          <g data-floor="" opacity={r3(f.away)} className="text-primary" stroke="currentColor" fill="none">
            {f.stars.slice(0, 7).map((s, i) => (
              <line key={i} data-drop="" x1={r1(s.x)} y1={dropFrom(s)} x2={r1(s.fx)} y2={r1(s.fy)} strokeWidth={0.8} strokeOpacity={0.4} strokeDasharray="2 4" />
            ))}
            {f.stars.slice(0, 7).map((s, i) => (
              <circle key={i} data-foot="" cx={r1(s.fx)} cy={r1(s.fy)} r={2} fill="currentColor" fillOpacity={0.55} stroke="none" />
            ))}
          </g>
        </g>

        {/* The stars around them, each at its own depth: on the opening, the sky's own. */}
        <g aria-hidden>
          {f.field.map((p, i) => (
            <circle key={i} data-field="" cx={r1(p.x)} cy={r1(p.y)} r={r3(p.r)} fill={FIELD[i].tint} opacity={r3(p.o)} />
          ))}
        </g>

        {/* The figure's lines; those on the path to the lit step brighten. */}
        <g data-lines="" stroke="#dfe8ff" strokeOpacity={0.5} strokeWidth={1.2} strokeLinecap="round" aria-hidden>
          {LINES.map(([a, b]) => {
            const [x1, y1, x2, y2] = span(f.stars[a], f.stars[b]);
            return <line key={`${a}-${b}`} data-line="" className="plough-line" x1={x1} y1={y1} x2={x2} y2={y2} />;
          })}
        </g>
        {/* The pen that traces the figure on the opening: a small soft point of light. */}
        <g data-tracer="" opacity={0} aria-hidden>
          <circle r={12} fill="url(#plough-halo-white)" />
          <circle r={1.8} fill="#fff" />
        </g>

        {/* The lit step: a ring round its star and a dashed one outside it, and a bent leader out
            to its card ending in a dot. The work map marks its stars the same way. */}
        <g data-marker="" className="plough-marker text-primary" aria-hidden>
          <circle r={11} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1} />
          <circle r={RING - 1} fill="none" className="lead-ring" />
        </g>
        <g aria-hidden>
          {STEPS.map((step, i) => {
            const l = lead(f.stars[step.star], f.cards[i]);
            return (
              <g key={i} data-lead="" className="plough-lead">
                <path d={l.d} pathLength={1} className="lead-line" />
                <circle cx={l.x} cy={l.y} r={2.5} className="lead-dot" />
              </g>
            );
          })}
        </g>

        {/* The stars: a wide soft halo, a bright core, and spikes on the brightest. Each is drawn
            around the origin at its own size, then placed and scaled by nearness with one transform. */}
        {STARS.map((s, i) => {
          const r = starR(s.mag);
          return (
            <g key={i} data-star="" transform={starAt(f.stars[i])} aria-hidden>
              <circle data-glow="" r={r1(r * 9)} fill={`url(#plough-halo-${s.tint})`} />
              <g className="plough-scint" style={SCINT[i]}>
                {s.mag < 2.5 && (
                  <g data-glow="">
                    <rect x={-0.6} y={r1(-r * 8)} width={1.2} height={r1(r * 16)} fill="url(#plough-spike-v)" />
                    <rect x={r1(-r * 5.5)} y={-0.5} width={r1(r * 11)} height={1} fill="url(#plough-spike-h)" />
                  </g>
                )}
                <circle r={r1(r * 1.6)} fill={TINT[s.tint]} opacity={0.35} />
                <circle r={r1(r * 0.85)} fill="#fff" />
              </g>
            </g>
          );
        })}

        {/* Each step's number beside its star, the hint that there is more there. */}
        <g aria-hidden>
          {STEPS.map((step, i) => {
            const p = numAt(f.stars[step.star]);
            return (
              <text key={i} data-num="" className="plough-num fill-primary font-mono text-[10px] tracking-[0.1em]" x={p.x} y={p.y}>
                0{i + 1}
              </text>
            );
          })}
        </g>

        {/* What the pointer and the keyboard reach: one target per star. */}
        {STEPS.map((step, i) => {
          const s = f.stars[step.star];
          return (
            <circle
              key={i}
              data-hit=""
              tabIndex={0}
              role="button"
              aria-label={`Step ${i + 1} of 7: ${step.title}. ${step.line}.`}
              className="plough-hit"
              cx={r1(s.x)}
              cy={r1(s.y)}
              r={18}
              fill="transparent"
            />
          );
        })}
      </svg>

      {/* A welcome at the foot of the screen, over a thin line showing how much has loaded. */}
      <p
        data-boot=""
        role="status"
        className="plough-boot pointer-events-none fixed inset-x-0 bottom-8 z-50 flex flex-col items-center gap-2.5 font-mono text-[11px] tracking-[0.12em] text-muted-foreground"
      >
        <span>Welcome to boreal.work</span>
        <span aria-hidden className="h-px w-40 overflow-hidden bg-foreground/15">
          <span data-bar="" className="block h-full origin-left bg-primary" style={{ scale: "0 1" }} />
        </span>
      </p>

      {/* On phones: the lit step as a caption under the picture, with buttons to step through. */}
      <div className="plough-caption absolute inset-x-0 top-full mt-3 flex items-center gap-3 lg:hidden">
        <button type="button" data-step-prev="" aria-label="Previous step" className="grid size-11 shrink-0 place-items-center rounded-full border border-white/10 text-muted-foreground">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <p className="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-center">
          <span className="font-mono text-[11px] tracking-[0.14em] text-primary uppercase">
            <span data-cap-num="">01</span> · <span data-cap-title="">{STEPS[0].title}</span>
          </span>
          <span data-cap-line="" className="text-sm text-foreground/85">
            {STEPS[0].line}
          </span>
        </p>
        <button type="button" data-step-next="" aria-label="Next step" className="grid size-11 shrink-0 place-items-center rounded-full border border-white/10 text-muted-foreground">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>

      {/* The steps' cards, each set in the model's space beside its star; one shows at a time. */}
      <ol aria-hidden className="plough-cards pointer-events-none absolute inset-0 hidden @container lg:block">
        {STEPS.map((step, i) => (
          <li key={step.title} data-card="" className="plough-card absolute" style={cardStyle(f.cards[i], step)}>
            <span className="cmap-card flex w-[14cqw] flex-col gap-0.5 rounded-md border px-[1.1cqw] py-[0.75cqw]">
              <span className="font-mono text-[max(8px,1.05cqw)] tracking-[0.14em] text-primary uppercase">
                0{i + 1} · {step.title}
              </span>
              <span className="text-[max(10px,1.3cqw)] leading-snug text-foreground/80">{step.line}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
