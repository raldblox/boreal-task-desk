"use client";

import { useEffect, useRef } from "react";

/*
 * The seven stars of the hero, keeping the reader company down the home page. When a slide turns,
 * the Plough lifts off the hero's picture (components/plough-art.tsx) and its stars fly to the next
 * slide, where each takes a place that means something:
 *   - who it's for: one star on each way in, joined along the cards, and their lines meeting in
 *     one star below, the rulebook they share;
 *   - the work: one star to each of the map's seven figures, which then draws in from it;
 *   - how it works: a star on each step, joined as the path a task takes, one on each promise, and
 *     the seventh is the task itself, going from step to step;
 *   - the finale: back up into the sky, as the Plough.
 *
 * A slide says where its stars sit with empty marks: `data-seat="<star>"` (0 to 6, the hero's
 * order: Dubhe, Merak, Phecda, Megrez, Alioth, Mizar, Alkaid). Pointing at or focusing anything
 * marked `data-seat-host="<star>"` brightens that star.
 *
 * The scroll drives it, not a clock: the stars are always as far along as the page is, so they run
 * backwards when it does. Drawn on one canvas over the page, and only while something moves.
 * Under less motion they change places at once, with no flight and no travelling task.
 */

type Pt = { x: number; y: number };
type Seat = Pt & { r: number };
type Slide = {
  id: string;
  top: number;
  /** In page coordinates; a pinned slide's seats stay with the screen once it is pinned. */
  seats: (Seat | null)[];
  pinned: boolean;
};

const N = 7;
/** The task, on "how it works": the star that travels. */
const TASK = 3;
const STEPS = [6, 4, 0];
const FIGURE: [number, number][] = [[6, 5], [5, 4], [4, 3], [3, 2], [2, 1], [1, 0], [0, 3]];

/** What joins the stars on each slide; `narrow` where the cards stack. */
const LINES: Record<string, { wide: [number, number][]; narrow: [number, number][] }> = {
  hero: { wide: FIGURE, narrow: FIGURE },
  audiences: { wide: [[6, 4], [4, 0], [5, 3], [2, 3], [1, 3]], narrow: [[6, 4], [4, 0], [5, 2], [2, 1], [1, 3]] },
  work: { wide: [], narrow: [] },
  how: { wide: [[6, 4], [4, 0]], narrow: [[6, 4], [4, 0]] },
  finale: { wide: FIGURE, narrow: FIGURE },
};
const ORDER = ["hero", "audiences", "work", "how", "finale", "footer"];

const HALO = ["255,206,160", "255,255,255", "255,255,255", "255,255,255", "255,255,255", "255,255,255", "190,210,255"];
const TEAL = "94,202,191";
const LAP = { hold: 1500, move: 900, rest: 1400 };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (n: number) => n * n * (3 - 2 * n);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function halo(rgb: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d")!;
  const f = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  f.addColorStop(0, `rgba(${rgb},0.75)`);
  f.addColorStop(0.16, `rgba(${rgb},0.3)`);
  f.addColorStop(0.42, `rgba(${rgb},0.08)`);
  f.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = f;
  g.fillRect(0, 0, 96, 96);
  return c;
}

export function StarGuide() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    const model = document.querySelector<SVGSVGElement>(".plough-3d");
    if (!canvas || !g || !model) return;
    const html = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const modelStars = Array.from(model.querySelectorAll("[data-star]")).slice(0, N);
    const map = document.querySelector<HTMLElement>("[data-deck='work'] .cmap");
    const halos = HALO.map(halo);
    const lit = halo(TEAL);

    let w = 0;
    let h = 0;
    let slides: Slide[] = [];
    let modelBox = { x: 0, y: 0, k: 1 };
    const offset = (el: HTMLElement) => {
      let x = 0;
      let y = 0;
      for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) {
        x += e.offsetLeft;
        y += e.offsetTop;
      }
      return { x, y };
    };
    // From the layout, not from where things are drawn: cards still rising in count as landed.
    const measure = () => {
      w = html.clientWidth;
      h = innerHeight;
      const q = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(w * q);
      canvas.height = Math.round(h * q);
      g.setTransform(q, 0, 0, q, 0, 0);
      const head = document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 0;
      const box = model.getBoundingClientRect();
      const vb = model.viewBox.baseVal;
      const k = Math.min(box.width / vb.width, box.height / vb.height);
      modelBox = { x: box.left + (box.width - vb.width * k) / 2, y: box.top + scrollY + (box.height - vb.height * k) / 2, k };
      slides = ORDER.flatMap((id) => {
        const el = document.querySelector<HTMLElement>(`[data-deck='${id}']`);
        if (!el) return [];
        const pinned = "deckSticky" in el.dataset && getComputedStyle(el).position === "sticky";
        const base = offset("deckSticky" in el.dataset && el.parentElement ? el.parentElement : el);
        const own = offset(el); // a pinned slide's own place moves while it is pinned; its wrapper's doesn't
        const seats: Slide["seats"] = Array(N).fill(null);
        el.querySelectorAll<HTMLElement>("[data-seat]").forEach((s) => {
          const at = offset(s);
          seats[Number(s.dataset.seat)] = { x: base.x + at.x - own.x, y: base.y + at.y - own.y, r: Number(s.dataset.seatR) || 2.4 };
        });
        return [{ id, top: base.y - head, seats, pinned }];
      });
    };

    /** Where star i sits on slide s, on screen. */
    const place = (s: Slide, i: number, y: number, now: number): Seat | null => {
      if (s.id === "hero") {
        const t = /translate\(([-\d.]+)[ ,]([-\d.]+)\)(?: scale\(([-\d.]+))?/.exec(modelStars[i]?.getAttribute("transform") ?? "");
        if (!t) return null;
        return { x: modelBox.x + Number(t[1]) * modelBox.k, y: modelBox.y + Number(t[2]) * modelBox.k - y, r: 3.2 * Number(t[3] ?? 1) * modelBox.k };
      }
      if (s.id === "footer") return place(slides[slides.length - 2], i, y, now);
      if (s.id === "how" && i === TASK) return task(s, y, now).at;
      const p = s.seats[i];
      if (!p) return null;
      return { ...p, y: p.y - y + (s.pinned ? Math.max(0, y - s.top) : 0) };
    };

    /** The task's way along the steps: where it is, and how far along the path (0 to 2). */
    let lap = 0;
    const task = (s: Slide, y: number, now: number) => {
      const legs = LAP.hold + LAP.move;
      const all = legs * 2 + LAP.hold + LAP.rest;
      const t = still.matches ? legs * 2 : (now - lap) % all;
      const leg = Math.min(2, Math.floor(t / legs));
      const along = Math.min(2, leg + (leg < 2 ? smooth(clamp01((t - leg * legs - LAP.hold) / LAP.move)) : 0));
      const a = s.seats[STEPS[Math.min(1, Math.floor(along))]];
      const b = s.seats[STEPS[Math.min(2, Math.floor(along) + 1)]];
      // Between laps it goes out at the end and comes on again at the start.
      const show = still.matches ? 1 : Math.min(clamp01(t / 400), clamp01((all - t) / 500));
      if (!a || !b) return { at: null, along, show };
      const f = along - Math.min(1, Math.floor(along));
      return { at: { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) - y, r: 3 }, along, show };
    };

    const glow = new Float32Array(N); // how lit each is by the pointer, eased
    const want = new Float32Array(N);
    const trails: Pt[][] = Array.from({ length: N }, () => []);
    let mapped = 0; // the map has taken its stars over
    let on = false;
    let raf = 0;
    let movedAt = -1e9;
    let last = 0;

    const line = (a: Pt, b: Pt, alpha: number, rgb = "223,232,255", width = 1.1) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (alpha < 0.01 || d < 26) return;
      const gap = 10 / d;
      g.strokeStyle = `rgba(${rgb},${alpha})`;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(lerp(a.x, b.x, gap), lerp(a.y, b.y, gap));
      g.lineTo(lerp(b.x, a.x, gap), lerp(b.y, a.y, gap));
      g.stroke();
    };

    const star = (i: number, p: Seat, alpha: number, teal: number) => {
      const r = p.r * (1 + 0.35 * glow[i]);
      const R = r * 8.5;
      g.globalAlpha = alpha * (1 - teal);
      g.drawImage(halos[i], p.x - R, p.y - R, R * 2, R * 2);
      if (teal > 0.01) {
        g.globalAlpha = alpha * teal;
        g.drawImage(lit, p.x - R, p.y - R, R * 2, R * 2);
      }
      // The brand's crossed needles, very fine.
      g.globalAlpha = alpha * 0.75;
      g.fillStyle = "#fff";
      const tall = r * 5;
      const across = r * 3.2;
      const thin = Math.max(0.45, r * 0.16);
      g.beginPath();
      g.moveTo(p.x, p.y - tall);
      g.lineTo(p.x + thin, p.y);
      g.lineTo(p.x, p.y + tall);
      g.lineTo(p.x - thin, p.y);
      g.closePath();
      g.moveTo(p.x - across, p.y);
      g.lineTo(p.x, p.y - thin);
      g.lineTo(p.x + across, p.y);
      g.lineTo(p.x, p.y + thin);
      g.closePath();
      g.fill();
      g.globalAlpha = alpha;
      g.beginPath();
      g.arc(p.x, p.y, r * 0.85, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    };

    const draw = (now: number) => {
      raf = 0;
      const dt = Math.min(50, now - last);
      last = now;
      const y = scrollY;
      let k = 0;
      slides.forEach((s, n) => {
        if (n && y >= Math.max(slides[n - 1].top, s.top - h)) k = n - 1;
      });
      if (slides.length > 1 && y >= slides[slides.length - 1].top) k = slides.length - 2;
      const from = slides[k];
      const to = slides[k + 1];
      if (!from || !to) return;
      const start = Math.max(from.top, to.top - h);
      let p = clamp01((y - start) / Math.max(1, to.top - start));
      const wide = w >= 768;
      // Where the slides are longer than the screen, people read as they scroll: the stars wait until
      // the old slide has mostly gone, and cross dimly.
      if (!wide) p = clamp01((p - 0.5) / 0.5);
      if (still.matches) p = Math.round(p);

      g.clearRect(0, 0, w, h);
      // At the top the hero's own picture has the stars.
      const away = !(k === 0 && p <= 0.0005) && !("booting" in html.dataset);
      if (away !== on) {
        on = away;
        if (on) html.dataset.guide = "";
        else delete html.dataset.guide;
        trails.forEach((t) => (t.length = 0));
      }
      if (!on) return;

      const rest = p >= 0.999 ? to : p <= 0.001 ? from : null;
      const how = from.id === "how" ? 1 - p : to.id === "how" ? p : 0;
      // The task sets off once the slide is there, and stops where it is when the slide is left, so it
      // flies on from there.
      if (from.id === "how") lap += p > 0.001 ? dt : 0;
      else if (how < 0.6) lap = now;
      const mapHas = rest?.id === "work" && map?.hasAttribute("data-ready") ? 1 : 0;
      mapped += (mapHas - mapped) * (1 - Math.exp(-dt / (mapHas ? 220 : 60)));

      const at: (Seat | null)[] = [];
      let busy = now - movedAt < 300 || Math.abs(mapHas - mapped) > 0.01;
      for (let i = 0; i < N; i++) {
        glow[i] += (want[i] - glow[i]) * (1 - Math.exp(-dt / 110));
        if (Math.abs(want[i] - glow[i]) > 0.01) busy = true;
        const a = place(from, i, y, now);
        const b = place(to, i, y, now);
        if (!a || !b) {
          at.push(null);
          continue;
        }
        // Each sets off a little after the last, and swings out on the way.
        const u = still.matches ? p : smooth(clamp01(p * 1.3 - (i / (N - 1)) * 0.3));
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const bow = Math.sin(Math.PI * u) * 0.16;
        at.push({ x: lerp(a.x, b.x, u) + dy * bow, y: lerp(a.y, b.y, u) - dx * bow, r: lerp(a.r, b.r, u) + Math.sin(Math.PI * u) * 0.5 });
      }

      const gone = to.id === "footer" ? clamp01(1 - p * 2.2) : 1;
      const shown = (1 - mapped) * gone * (wide ? 1 : 1 - 0.65 * Math.sin(Math.PI * p));
      const lines = (s: Slide, alpha: number) => {
        const set = LINES[s.id]?.[wide ? "wide" : "narrow"] ?? [];
        for (const [a, b] of set) {
          const [m, n] = [at[a], at[b]];
          if (!m || !n) continue;
          const g2 = Math.max(glow[a], glow[b]);
          line(m, n, alpha * shown * 0.42);
          if (g2 > 0.01) line(m, n, alpha * shown * g2 * 0.8, TEAL, 1.4);
        }
      };
      // One slide's figure comes undone as the next one's joins up.
      const same = to.id === "footer";
      lines(from, same ? 1 : smooth(clamp01(1 - p * 2.4)));
      if (!same) lines(to, smooth(clamp01((p - 0.72) / 0.28)));

      let show = 1;
      if (how > 0.6) {
        const s = from.id === "how" ? from : to;
        const t = task(s, y, now);
        show = lerp(1, t.show, clamp01((how - 0.6) / 0.4));
        // The way it has come stays lit behind it, and each step lights as it gets there.
        const strength = clamp01((how - 0.75) / 0.25) * t.show * 0.85;
        const here = at[TASK];
        STEPS.forEach((n, j) => {
          const a = at[n];
          const b = at[STEPS[j + 1]];
          if (a && b && here && t.along > j) line(a, t.along >= j + 1 ? b : here, strength, TEAL, 1.5);
        });
        if (!still.matches) busy = true;
      }

      for (let i = 0; i < N; i++) {
        const s = at[i];
        const trail = trails[i];
        if (!s) {
          trail.length = 0;
          continue;
        }
        trail.push({ x: s.x, y: s.y });
        if (trail.length > 12) trail.shift();
        if (!still.matches && !rest) {
          for (let j = 1; j < trail.length; j++) {
            const f = j / trail.length;
            g.strokeStyle = `rgba(207,233,255,${0.5 * f * f * shown})`;
            g.lineWidth = 0.4 + 1.3 * f;
            g.beginPath();
            g.moveTo(trail[j - 1].x, trail[j - 1].y);
            g.lineTo(trail[j].x, trail[j].y);
            g.stroke();
          }
        } else if (rest) trail.length = 0;
        const teal = i === TASK ? how : glow[i];
        star(i, s, shown * (i === TASK ? show : 1), teal);
      }
      if (busy) wake();
    };
    const wake = () => {
      if (!raf && !document.hidden) raf = requestAnimationFrame(draw);
    };

    const moved = () => {
      movedAt = performance.now();
      wake();
    };
    const sized = () => {
      measure();
      moved();
    };
    const host = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>("[data-seat-host]");
      const i = el && (e.type === "pointerover" || e.type === "focusin") ? Number(el.dataset.seatHost) : -1;
      want.fill(0);
      if (i >= 0) want[i] = 1;
      wake();
    };

    measure();
    moved();
    const size = new ResizeObserver(sized);
    size.observe(document.body);
    // The map draws its figures in once it is on screen; its stars take over from these then.
    const watch = new MutationObserver(wake);
    if (map) watch.observe(map, { attributes: true, attributeFilter: ["data-ready"] });
    const events = ["pointerover", "pointerout", "focusin", "focusout"] as const;
    events.forEach((e) => document.addEventListener(e, host));
    window.addEventListener("scroll", moved, { passive: true });
    window.addEventListener("resize", sized);
    document.addEventListener("visibilitychange", wake);
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      watch.disconnect();
      events.forEach((e) => document.removeEventListener(e, host));
      window.removeEventListener("scroll", moved);
      window.removeEventListener("resize", sized);
      document.removeEventListener("visibilitychange", wake);
      delete html.dataset.guide;
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-30 size-full" />;
}
