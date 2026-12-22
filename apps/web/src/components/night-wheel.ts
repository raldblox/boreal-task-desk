import { H as SKY_H, W as SKY_W } from "@/components/boreal-backdrop";
import { SKY_HORIZON } from "@/components/night-land";
import { catalog, LAT, siderealAngle } from "@/components/night-stars";

/*
 * The night of the home page's opening (components/plough-art.tsx), on a canvas over the backdrop's
 * own sky: the same star catalogue, seen by a camera that looks at the pole star while the sky
 * turns about it, then comes to rest exactly where the backdrop draws its stars, so the one can
 * give way to the other unseen.
 *
 * The turning is the real one: sidereal time runs on, anticlockwise as you face north, and slows
 * to the page's own hour. Each star leaves the trail a long exposure would, as long as the sky is
 * quick, drawn back to a point as it settles. Nothing else is in the sky: no haze, no Milky Way, only
 * stars on the dark. `t` is always milliseconds from the opening's start.
 */

const RAD = Math.PI / 180;
const REST_PITCH = 10 * RAD; // the backdrop's lens (night-stars.ts, starPoints)
const POLE_PITCH = 65 * RAD; // straight at the pole, so the trails are round
const F = (SKY_HORIZON - SKY_H / 2) / Math.tan(REST_PITCH);

/** The sky's turning: how far (degrees), how long, and the exposure its trails show. */
const TURN = { deg: 115, for: 2700, exposure: 420 };
/** The camera leaves the pole for the backdrop's own view while the sky gathers into the hero. */
export const CAMERA = { from: 2450, for: 1350 };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => n * n * (3 - 2 * n);
const inOut = (n: number) => (n < 0.5 ? 4 * n * n * n : 1 - (-2 * n + 2) ** 3 / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export type Dot = { x: number; y: number };
/** A star's path over the last moments, oldest first, in screen pixels. */
export type Streak = { path: Dot[]; a: number; w: number };
/** `c` and `s`: the star's equatorial direction, so a frame needs no trigonometry per star. */
type Sky = { cx: number; cy: number; sd: number; r: number; o: number; tint: 0 | 1 | 2; phase: number };

const INK = ["#cfdcff", "#f3f5ff", "#ffd9ae"] as const;

let stars: Sky[] | null = null;
/** The catalogue as this canvas draws it: sizes and brightness by the backdrop's own rule. */
function sky(): Sky[] {
  stars ??= catalog().map((s) => ({
    cx: Math.cos(s.dec) * Math.cos(s.ra),
    cy: Math.cos(s.dec) * Math.sin(s.ra),
    sd: Math.sin(s.dec),
    r: Math.min(0.42 + 0.17 * Math.sqrt(s.flux), 2.4) / 1.4,
    o: Math.min(1, 0.16 + 0.07 * s.flux),
    tint: s.tint[2] < 0.86 ? 2 : s.tint[0] < 0.9 ? 0 : 1,
    phase: s.phase,
  }));
  return stars;
}

/** A soft round light, drawn once and stamped. */
function glow(rgb: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, `rgba(${rgb},1)`);
  fade.addColorStop(0.25, `rgba(${rgb},0.45)`);
  fade.addColorStop(0.6, `rgba(${rgb},0.1)`);
  fade.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return c;
}

export type Wheel = {
  /** Where star `i` of the catalogue stands on screen (CSS pixels) at t, seen by the camera as it
   *  was at `eye`; null behind the camera. */
  where: (i: number, t: number, eye?: number) => Dot | null;
  /** Star `i`'s radius on screen at t, in CSS pixels, and how bright it is. */
  look: (i: number, t: number) => { r: number; o: number };
  /** The brightest stars on screen at t (the Plough's own aside), brightest first. */
  brightest: (n: number, t: number) => number[];
  /** Star `i` leaves the sky at `at`: the hero has it from then on. */
  give: (i: number, at: number) => void;
  draw: (t: number, streaks: Streak[]) => void;
  clear: () => void;
};

/** Null when there is no canvas to draw on or no sky to come to rest on. */
export function nightWheel(): Wheel | null {
  const canvas = document.querySelector<HTMLCanvasElement>("[data-wheel]");
  const g = canvas?.getContext("2d");
  const rest = document.querySelector<SVGGElement>('.sky-stars[data-sky="live"]')?.ownerSVGElement?.getScreenCTM();
  if (!canvas || !g || !rest) return null;
  const box = canvas.getBoundingClientRect();
  const w = box.width;
  const h = box.height;
  if (!w || !h) return null;
  const q = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * q);
  canvas.height = Math.round(h * q);

  const all = sky();
  const gone = new Float64Array(all.length).fill(Infinity);
  const lst0 = siderealAngle(0);
  const S = rest.a;
  // The first view holds the whole Plough's circle (41° out from the pole), whatever the screen.
  const wide = Math.min(1, (Math.min(w * 0.49, h * 0.47) / (F * S * Math.tan(41 * RAD))));
  const poleY = (pitch: number) => -F * Math.tan(POLE_PITCH - pitch);
  const restPole = { x: rest.e + S * (SKY_W / 2), y: rest.f + S * (SKY_H / 2 + poleY(REST_PITCH)) };

  /** Sidereal time at t: quick at first, easing down to the page's own hour. */
  const hour = (t: number) => lst0 - TURN.deg * RAD * (1 - clamp01(t / TURN.for)) ** 2.6;
  const camera = (t: number) => {
    const k = inOut(clamp01((t - CAMERA.from) / CAMERA.for));
    const pitch = lerp(POLE_PITCH, REST_PITCH, k);
    return {
      cp: Math.cos(pitch),
      sp: Math.sin(pitch),
      // Drawing slowly closer the whole time.
      z: S * lerp(wide * (1 + 0.06 * smooth(clamp01(t / CAMERA.from))), 1, k),
      x: lerp(w / 2, restPole.x, k),
      y: lerp(h * 0.5, restPole.y, k),
      py: poleY(pitch),
    };
  };
  type Cam = ReturnType<typeof camera>;
  const cosLat = Math.cos(LAT);
  const sinLat = Math.sin(LAT);
  /** An hour as its cosine and sine, worked out once for every star. */
  const turned = (lst: number) => ({ c: Math.cos(lst), s: Math.sin(lst) });
  // As night-stars.ts, horizontal(): x east, y up, z north.
  const at = (s: Sky, l: { c: number; s: number }, c: Cam): Dot | null => {
    const u = s.cx * l.c + s.cy * l.s;
    const x = s.cy * l.c - s.cx * l.s;
    const y = sinLat * s.sd + cosLat * u;
    const z = cosLat * s.sd - sinLat * u;
    const depth = y * c.sp + z * c.cp;
    if (depth <= 0.12) return null;
    return { x: c.x + (c.z * F * x) / depth, y: c.y + c.z * ((-F * (y * c.cp - z * c.sp)) / depth - c.py) };
  };
  const inside = (p: Dot | null, m = 0): p is Dot => !!p && p.x > -m && p.x < w + m && p.y > -m && p.y < h + m;

  const lights = [glow("190,208,255"), glow("236,241,255"), glow("255,205,150")];

  const size = (c: Cam) => Math.max(c.z / S, 0.8) * S;

  return {
    where: (i, t, eye = t) => at(all[i], turned(hour(t)), camera(eye)),
    look: (i, t) => ({ r: all[i].r * size(camera(t)), o: all[i].o }),
    brightest: (n, t) => {
      const c = camera(t);
      const now = turned(hour(t));
      return all
        .map((s, i) => ({ i, o: s.o * s.r, p: at(s, now, c) }))
        .filter((s) => s.i > 7 && inside(s.p))
        .sort((a, b) => b.o - a.o)
        .slice(0, n)
        .map((s) => s.i);
    },
    give: (i, when) => {
      gone[i] = when;
    },
    draw: (t, streaks) => {
      const c = camera(t);
      const lst = hour(t);
      const now = turned(lst);
      const up = smooth(clamp01(t / 500));
      g.setTransform(q, 0, 0, q, 0, 0);
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = "lighter";

      // The trails: where each star has been over the exposure, the older half fainter.
      const swept = lst - hour(t - TURN.exposure);
      const px = size(c);
      const before = Math.min(swept, lst - hour(0) + 12 * RAD);
      if (before > 0.004) {
        const steps = Math.max(2, Math.ceil(before / (4 * RAD)));
        const half = Math.ceil(steps / 2);
        const hours = Array.from({ length: steps + 1 }, (_, k) => turned(lst - before * (1 - k / steps)));
        for (let ink = 0; ink < 3; ink++) {
          for (let big = 0; big < 2; big++) {
            const old = new Path2D();
            const fresh = new Path2D();
            for (let i = 0; i < all.length; i++) {
              const s = all[i];
              if (s.tint !== ink || s.o > 0.45 !== (big === 1) || t >= gone[i]) continue;
              if (!inside(at(s, now, c), 60)) continue;
              for (let k = 0; k <= steps; k++) {
                const p = at(s, hours[k], c);
                if (!p) continue;
                if (k === 0) old.moveTo(p.x, p.y);
                else if (k <= half) old.lineTo(p.x, p.y);
                if (k === half) fresh.moveTo(p.x, p.y);
                else if (k > half) fresh.lineTo(p.x, p.y);
              }
            }
            g.strokeStyle = INK[ink];
            g.lineWidth = big ? 1.5 : 0.8;
            g.globalAlpha = up * (big ? 0.3 : 0.12);
            g.stroke(old);
            g.globalAlpha = up * (big ? 0.7 : 0.28);
            g.stroke(fresh);
          }
        }
      }

      // The stars themselves, the brighter ones with their light around them.
      for (let i = 0; i < all.length; i++) {
        if (t >= gone[i]) continue;
        const s = all[i];
        const p = at(s, now, c);
        if (!inside(p, 20)) continue;
        const r = s.r * px;
        const live = s.o * up * (1 - 0.18 * (1 + Math.sin(t / 130 + s.phase * 7)) * 0.5);
        if (s.o > 0.5 && i > 7) {
          const R = r * 6;
          g.globalAlpha = live * 0.5;
          g.drawImage(lights[s.tint], p.x - R, p.y - R, R * 2, R * 2);
        }
        g.globalAlpha = live;
        g.fillStyle = INK[s.tint];
        if (r < 0.9) g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        else {
          g.beginPath();
          g.arc(p.x, p.y, r, 0, Math.PI * 2);
          g.fill();
        }
      }

      // What has left the sky draws a streak on its way into the hero.
      g.lineCap = "round";
      g.strokeStyle = "#cfe9ff";
      for (const s of streaks) {
        // Thin and faint at the tail, brightest at the star.
        const n = s.path.length - 1;
        for (let k = 1; k <= n; k++) {
          g.globalAlpha = s.a * (k / n) ** 1.6;
          g.lineWidth = s.w * (0.35 + 0.65 * (k / n));
          g.beginPath();
          g.moveTo(s.path[k - 1].x - box.left, s.path[k - 1].y - box.top);
          g.lineTo(s.path[k].x - box.left, s.path[k].y - box.top);
          g.stroke();
        }
      }
      g.globalAlpha = 1;
    },
    clear: () => {
      // Let its memory go too.
      canvas.width = canvas.height = 0;
    },
  };
}
