"use client";

import { useEffect, useRef } from "react";

import { CRATERS, FACE, LAND, MOON, QUAD, STAR, STAR_VERT, TAIL, TAIL_VERT } from "@/components/moon-shaders";

/*
 * How boreal.work works, told by the sky. One moon stays beside the words while the slides turn,
 * and what happens to it is what each slide says:
 *   - the problem: a new moon. It is there, but nobody can see its face;
 *   - someone goes: a comet comes in from far away, and the light starts across;
 *   - the proof: the moon lit, every crater to be seen, with what comes back marked on it;
 *   - the money: a total eclipse holds the light back, then lets it go (the diamond ring).
 * Leaving the hero, its stars go out behind the dark moon; they come back as the comet's dust; and
 * after the eclipse they fly out to be the stars of the work map.
 *
 * The scroll drives it, so it runs backwards too. It draws only while something moves: at rest,
 * only the comet and the corona do, at 30 frames a second. Under less motion each slide simply
 * shows its own sky. Without WebGL the words stand alone.
 */

const DECK = ["hero", "problem", "goes", "proof", "money", "work"] as const;
const COUNT = 420;
const SPAN = 3.3; // how far the corona reaches, in moon radii
const HELD_MS = 3200;
const LAP_MS = 10500;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ramp = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** A value read off a row of keys, one per slide, easing from each to the next. */
const key = (row: number[], s: number) => {
  const i = Math.min(row.length - 2, Math.max(0, Math.floor(s)));
  return lerp(row[i], row[i + 1], ramp(0, 1, s - i));
};
/** The same numbers every time. */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

//                hero problem goes proof money work
const SUN_AT = [174, 163, 84, 30, -180, -180]; // degrees round from in front of us; past 90 it is behind
const WIDE_R = [0.36, 0.36, 0.29, 0.385, 0.235, 0.12];
const SLIM_R = [0.19, 0.19, 0.155, 0.2, 0.13, 0.08];

export function MoonStory() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, powerPreference: "low-power" });
    if (!canvas || !gl) return;
    const html = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const found = DECK.map((id) => document.querySelector<HTMLElement>(`[data-deck='${id}']`));
    if (found.some((e) => !e)) return;
    const slides = found as HTMLElement[];
    const money = slides[4];

    /* ------------------------------------------------------------ programs */
    // Compiled off the main thread where the browser can, and asked about only once done.
    const quick = gl.getExtension("KHR_parallel_shader_compile");
    const make = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
        gl.deleteShader(s);
      }
      gl.bindAttribLocation(p, 0, vs === STAR_VERT ? "s" : "a");
      gl.linkProgram(p);
      const at: Record<string, WebGLUniformLocation | null> = {};
      return { p, u: (n: string) => (n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n))) };
    };
    type Program = ReturnType<typeof make>;
    let made: Record<"land" | "craters" | "face" | "moon" | "tail" | "dots", Program> | null = null;
    let state: "waiting" | "compiling" | "ready" | "failed" = "waiting";
    /** Gets the programs ready without holding anything up; true once they are. */
    const prepared = () => {
      if (state === "ready") return true;
      if (state === "failed") return false;
      if (!made) {
        made = { land: make(QUAD, LAND), craters: make(QUAD, CRATERS), face: make(QUAD, FACE), moon: make(QUAD, MOON), tail: make(TAIL_VERT, TAIL), dots: make(STAR_VERT, STAR) };
        state = "compiling";
        return false;
      }
      const all = Object.values(made);
      if (quick && !all.every(({ p }) => gl.getProgramParameter(p, quick.COMPLETION_STATUS_KHR))) return false;
      const bad = all.find(({ p }) => !gl.getProgramParameter(p, gl.LINK_STATUS));
      if (bad && !gl.isContextLost()) console.error("moon:", gl.getProgramInfoLog(bad.p));
      state = bad ? "failed" : "ready";
      return !bad;
    };

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const starBuf = gl.createBuffer();
    const starData = new Float32Array(COUNT * 4);
    gl.enableVertexAttribArray(0);
    const square = () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    };

    // The surface is made once, a pass a frame, so it never holds the page up.
    const SIZE = window.matchMedia("(pointer: coarse)").matches ? 768 : 1280;
    const SIZES = 6; // of crater, large to small
    const PASSES = SIZES + 2;
    const sheets = [0, 1, 2].map((n) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIZE, SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const soft = n === 2 ? gl.LINEAR : gl.NEAREST; // packed heights can't be blended
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, soft], [gl.TEXTURE_MAG_FILTER, soft], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return tex;
    });
    const surface = sheets[2];
    const target = gl.createFramebuffer();
    let baked = 0;
    const bake = ({ land, craters, face }: NonNullable<typeof made>) => {
      const end = baked === PASSES - 1;
      const run = baked === 0 ? land : end ? face : craters;
      gl.bindTexture(gl.TEXTURE_2D, sheets[(baked + 1) % 2]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, end ? surface : sheets[baked % 2], 0);
      gl.viewport(0, 0, SIZE, SIZE);
      gl.disable(gl.BLEND);
      gl.useProgram(run.p);
      square();
      gl.uniform4f(run.u("box"), 0, 0, 1, 1);
      if (run === craters) {
        const o = baked - 1;
        gl.uniform1f(run.u("o"), o);
        gl.uniform1f(run.u("f"), 5.2 * 1.95 ** o);
        gl.uniform1f(run.u("a"), 0.026 * 0.56 ** o);
        gl.uniform1f(run.u("most"), o < 2 ? 0.42 : 0.66);
      }
      if (end) gl.uniform1f(run.u("texel"), 1 / SIZE);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (++baked === PASSES) sheets.slice(0, 2).forEach((t) => gl.deleteTexture(t));
    };

    /* ------------------------------------------------------------ where things are */
    let w = 1;
    let h = 1;
    let head = 0;
    let dpr = 1;
    let wide = true;
    let tops: number[] = [];
    let mid = { x: 0, y: 0 };
    let mapAt: { x: number; y: number }[] = [];
    let heroAt: { x: number; y: number }[] = [];
    const marks = Array.from(slides[3].querySelectorAll<HTMLElement>(".moon-mark"));
    const words = slides.slice(1, 5).map((s) => s.querySelector<HTMLElement>("[data-words]"));
    const sheet = document.querySelector<HTMLElement>("[data-deck='work'] .cmap-sky");
    const radius = (s: number) => {
      const r = key(wide ? WIDE_R : SLIM_R, s) * (h - head);
      return Math.min(r, w * (wide ? 0.235 : 0.37));
    };
    const pageTop = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
    const measure = () => {
      w = html.clientWidth;
      h = innerHeight;
      dpr = Math.min(1.5, devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      head = document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 0;
      wide = w >= 1024;
      tops = slides.map((el) => pageTop(el) - head);
      mid = wide ? { x: Math.min(w * 0.72, w / 2 + 380), y: head + (h - head) * 0.5 } : { x: w / 2, y: head + (h - head) * 0.265 };
      // What is written on or under the moon goes where the moon will be on that slide.
      slides.forEach((el, i) => {
        const r = radius(i);
        el.querySelectorAll<HTMLElement>("[data-moon-at]").forEach((m) => {
          const [x, y] = m.dataset.moonAt!.split(",").map(Number);
          m.style.left = `${mid.x + x * r - el.getBoundingClientRect().left}px`;
          m.style.top = `${mid.y - head + y * r}px`;
        });
      });
      const box = sheet?.getBoundingClientRect();
      const vb = sheet?.querySelector("svg")?.viewBox.baseVal;
      if (box && vb)
        mapAt = Array.from(sheet!.querySelectorAll<SVGElement>("[data-map-star]")).map((c) => {
          const [x, y] = c.dataset.mapStar!.split(",").map(Number);
          return { x: box.left + (x / vb.width) * box.width, y: box.top + scrollY + (y / vb.height) * box.height };
        });
      heroAt = [];
    };
    /** The hero's own stars, read as they are left, so the flight starts where they stand. */
    const rand = seeded(41);
    const seeds = Array.from({ length: COUNT }, () => [rand(), rand(), rand(), rand()]);
    const readHero = () => {
      const pic = document.querySelector(".plough-3d");
      const stars = pic ? Array.from(pic.querySelectorAll("[data-star]")).slice(0, 7) : [];
      const b = pic?.getBoundingClientRect();
      heroAt = seeds.map(([a, c, , d], i) => {
        const s = stars[i]?.getBoundingClientRect();
        if (s && s.width) return { x: s.left + s.width / 2, y: s.top + s.height / 2 + scrollY };
        const t = a * Math.PI * 2;
        const k = Math.sqrt(c) * (0.7 + 0.3 * d);
        return b ? { x: b.left + b.width * (0.5 + 0.55 * k * Math.cos(t)), y: b.top + scrollY + b.height * (0.42 + 0.6 * k * Math.sin(t)) } : { x: w * a, y: h * c };
      });
    };

    /** How far through the story the page is: 0 on the hero, 1 on the problem, and so on. */
    const where = () => {
      const y = scrollY;
      let k = 0;
      for (let i = 1; i < tops.length; i++) if (y >= Math.max(tops[i - 1], tops[i] - h + head)) k = i - 1;
      const from = Math.max(tops[k], tops[k + 1] - h + head);
      const s = k + clamp((y - from) / Math.max(1, tops[k + 1] - from));
      return still.matches ? Math.round(s) : s;
    };

    /* ------------------------------------------------------------ a frame */
    let raf = 0;
    let last = 0;
    let shown = -1;
    let movedAt = -1e9;
    let since = 0; // when the eclipse came to rest
    let phase = "";
    let away = false;
    const say = (p: string) => {
      if (p === phase) return;
      phase = p;
      if (p) money.dataset.phase = p;
      else delete money.dataset.phase;
    };

    const draw = (now: number) => {
      raf = 0;
      // The opening has the machine to itself; all this waits for it to finish.
      if ("booting" in html.dataset && scrollY < 4) return;
      if (!prepared() || !made) {
        if (state === "compiling") wake();
        return;
      }
      if (baked < PASSES) {
        bake(made);
        return wake();
      }
      const { moon, tail, dots } = made;
      const s = where();
      const resting = now - movedAt > 220;
      const alive = !still.matches && ((s > 1.2 && s < 2.9) || (s > 3.5 && s < 4.5));
      if (resting && alive && now - last < 31) return wake();
      const moved = s !== shown;
      if (moved || !resting) movedAt = moved ? now : movedAt;
      shown = s;
      last = now;

      const gone = s > 0.002 && !("booting" in html.dataset);
      if (gone !== away) {
        away = gone;
        if (gone) {
          readHero();
          html.dataset.away = "";
        } else delete html.dataset.away;
      }

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      // On phones the words come up under the moon, and each line goes out as it reaches it.
      const foot = mid.y + SLIM_R[3] * (h - head);
      const at = wide ? [] : words.map((el) => foot - (el?.getBoundingClientRect().top ?? h));
      words.forEach((el, i) => {
        if (el) el.style.maskImage = wide || at[i] < -44 ? "" : `linear-gradient(to bottom, transparent ${at[i].toFixed(0)}px, #000 ${(at[i] + 44).toFixed(0)}px)`;
      });
      if (s <= 0.002 || s >= 4.999) {
        say("");
        if (!resting) wake();
        return;
      }

      // The marks belong to the lit moon: they come on, one by one, once it is there.
      marks.forEach((m, i) => (m.style.opacity = ramp(0.86 + i * 0.03, 0.91 + i * 0.03, 1 - Math.abs(s - 3)).toFixed(3)));

      const time = still.matches ? 0 : now / 1000;
      const r = radius(s);
      // It rises into the first slide, and draws off as the work comes up.
      const x = mid.x;
      const y = mid.y + (1 - ramp(0.1, 1, s)) * (h * 0.42) - ramp(4, 4.8, s) * h * 0.16;
      const alpha = ramp(0.08, 0.45, s) * (1 - ramp(4.2, 4.72, s));
      const around = (key(SUN_AT, s) * Math.PI) / 180;
      const lean = 0.13 * Math.cos(around / 2);
      const sun = [Math.sin(around) * Math.cos(lean), Math.sin(lean), Math.cos(around) * Math.cos(lean)];
      const corona = ramp(3.62, 3.98, s);

      // The eclipse: the light is held, let go, and held again for the next task.
      let jewel = 0;
      if (corona < 0.9) since = now;
      else {
        const t = (now - since) % LAP_MS;
        jewel = still.matches ? 0.75 : ramp(HELD_MS, HELD_MS + 1500, t) * (1 - ramp(LAP_MS - 1700, LAP_MS - 300, t));
      }
      say(corona < 0.9 ? "" : still.matches ? "both" : jewel > 0.25 ? "paid" : "held");

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      if (alpha > 0.003) {
        const span = corona > 0 ? SPAN : 1.02;
        gl.useProgram(moon.p);
        square();
        gl.uniform4f(moon.u("box"), (x / w) * 2 - 1, 1 - (y / h) * 2, ((r * span) / w) * 2, ((r * span) / h) * 2);
        gl.uniform3f(moon.u("sun"), sun[0], sun[1], sun[2]);
        gl.uniform1f(moon.u("span"), span);
        gl.uniform1f(moon.u("px"), 0.9 / (r * dpr));
        gl.uniform1f(moon.u("alpha"), alpha);
        gl.uniform1f(moon.u("corona"), corona);
        gl.uniform1f(moon.u("jewel"), jewel);
        gl.uniform1f(moon.u("time"), time);
        gl.uniform1f(moon.u("earth"), 0.13 * (1 - ramp(1.2, 2.4, s)) + 0.012);
        gl.bindTexture(gl.TEXTURE_2D, surface);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // The comet: in from far off to the west, close over the moon, and round behind it.
      const c = clamp((s - 1.4) / 1.4);
      const bx = lerp(-2.3, 1.45, c);
      const cx = x + bx * r;
      const cy = y - r * (1.33 - 0.2 * bx * bx * (bx < 0 ? 0.35 : 1.4)) + Math.sin(time * 0.25) * 1.5;
      const slope = bx < 0 ? 0.14 * bx : 0.56 * bx;
      const angle = Math.atan2(-slope - 0.16, -1);
      const dir = { x: Math.cos(angle), y: Math.sin(angle) };
      const long = Math.min(r * 2.7, w * 0.62) * (0.72 + 0.28 * ramp(1.3, 2, s));
      const light = ramp(1.56, 1.86, s) * (1 - ramp(2.35, 2.78, s));
      if (light > 0.003) {
        gl.useProgram(tail.p);
        square();
        gl.uniform2f(tail.u("head"), cx, cy);
        gl.uniform2f(tail.u("along"), dir.x, dir.y);
        gl.uniform2f(tail.u("view"), w, h);
        gl.uniform1f(tail.u("len"), long);
        gl.uniform1f(tail.u("alpha"), light);
        gl.uniform1f(tail.u("time"), time);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      if (!still.matches) {
        const y0 = scrollY;
        for (let i = 0; i < COUNT; i++) {
          const [a, b, e, d] = seeds[i];
          let px = 0;
          let py = 0;
          let size = 0.5 + 0.75 * d * d;
          let l = 0;
          if (s < 1.15) {
            // Behind the moon: drawn in to its edge, and out.
            const k = ramp(0.04 + a * 0.22, 0.62 + a * 0.36, s);
            const o = heroAt[i] ?? { x: 0, y: 0 };
            const ox = o.x - x;
            const oy = o.y - y0 - y;
            const turn = k * k * 1.15;
            const far = Math.hypot(ox, oy);
            const q = lerp(far, r * 0.94, k);
            const t = Math.atan2(oy, ox) + turn;
            px = x + Math.cos(t) * q;
            py = y + Math.sin(t) * q;
            if (i < 7) size = lerp(3, 1.4, k);
            l = ramp(0, 0.05, s) * clamp((q - r) / (r * 0.12)) * (0.55 + 0.45 * d);
          } else if (s < 3) {
            // The comet's dust.
            const run = (e + time * (0.012 + 0.012 * d)) % 1;
            const off = (b - 0.5) * 0.3 * run + 0.2 * run * run;
            px = cx + (dir.x * run - dir.y * off) * long;
            py = cy + (dir.y * run + dir.x * off) * long;
            size *= 0.75;
            l = light * (1 - run) * (0.25 + 0.6 * d) * ramp(0, 0.03, run);
          } else if (s > 4 && mapAt.length) {
            // Let go with the light: out to the work map, each to one of its stars.
            const m = mapAt[i % mapAt.length];
            const loose = i >= mapAt.length ? 26 : 0;
            const k = ramp(0.12 + a * 0.2, 0.7 + a * 0.28, s - 4);
            const t = b * Math.PI * 2;
            const sx = x + Math.cos(t) * r * 1.02;
            const sy = y + Math.sin(t) * r * 1.02;
            const ex = m.x + (e - 0.5) * 2 * loose;
            const ey = m.y - y0 + (d - 0.5) * 2 * loose;
            const bow = Math.sin(Math.PI * k) * 0.16;
            px = lerp(sx, ex, k) + (ey - sy) * bow;
            py = lerp(sy, ey, k) - (ex - sx) * bow;
            if (!loose) size = lerp(size, 1.7, k);
            l = ramp(0.08, 0.3, s - 4) * lerp(1, clamp((Math.hypot(px - x, py - y) - r) / (r * 0.1)), clamp(alpha * 2)) * (wide ? 1 : 0.6) * (loose ? 0.75 * (1 - ramp(0.72, 0.98, s - 4)) : 0.95);
          }
          starData.set([px, py, size, l], i * 4);
        }
        gl.useProgram(dots.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
        gl.bufferData(gl.ARRAY_BUFFER, starData, gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
        gl.uniform2f(dots.u("view"), w, h);
        gl.uniform1f(dots.u("dpr"), dpr);
        gl.drawArrays(gl.POINTS, 0, COUNT);
      }
      if (alive || !resting) wake();
    };
    const wake = () => {
      if (!raf && !document.hidden && !gl.isContextLost()) raf = requestAnimationFrame(draw);
    };
    const moved = () => {
      movedAt = performance.now();
      wake();
    };
    const sized = () => {
      measure();
      moved();
    };
    measure();
    const ready = window.setInterval(() => {
      if ("booting" in html.dataset && scrollY < 4) return;
      clearInterval(ready);
      moved();
    }, 400);
    const size = new ResizeObserver(sized);
    size.observe(document.body);
    window.addEventListener("scroll", moved, { passive: true });
    window.addEventListener("resize", sized);
    document.addEventListener("visibilitychange", wake);
    still.addEventListener("change", moved);
    return () => {
      clearInterval(ready);
      cancelAnimationFrame(raf);
      size.disconnect();
      window.removeEventListener("scroll", moved);
      window.removeEventListener("resize", sized);
      document.removeEventListener("visibilitychange", wake);
      still.removeEventListener("change", moved);
      delete html.dataset.away;
      say("");
      words.forEach((el) => el && (el.style.maskImage = ""));
      marks.forEach((el) => (el.style.opacity = ""));
      if (made) for (const { p } of Object.values(made)) gl.deleteProgram(p);
      sheets.forEach((t) => gl.deleteTexture(t));
      gl.deleteFramebuffer(target);
      gl.deleteBuffer(quad);
      gl.deleteBuffer(starBuf);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-[5] size-full" />;
}
