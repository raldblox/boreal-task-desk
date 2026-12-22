"use client";

import { useEffect, useRef } from "react";

import { CRATERS, FACE, GLOW, LAND, MOON, QUAD, STAR, STAR_VERT, TAIL, TAIL_VERT } from "@/components/moon-shaders";

/*
 * How boreal.work works, told by one drawing in the sky. It is a single cloud of stars, never
 * swapped for another, and what it makes on each slide is what the slide says:
 *   - the hero: the Plough, which it leaves;
 *   - the problem: the stars wind in and build a moon, and it is dark. It's there; you can't see it;
 *   - someone goes: they stream off it as a comet, in from far away, and the light starts across;
 *   - the proof: the comet goes round behind, and the moon stands lit, its path still round it;
 *   - the money: the sun goes in. A total eclipse holds the light back, then lets it go;
 *   - the work: let go, the light bursts and wheels into a galaxy, each cluster a kind of work.
 *
 * The scroll says which scene; the sky takes its own time getting there (`shown` follows it), so a
 * quick turn of the page still plays in full, and it all runs backwards too. Under less motion each
 * slide simply shows its own sky. Without WebGL the words and the work's stars stand alone.
 */

const DECK = ["hero", "problem", "goes", "proof", "money", "work", "finale"] as const;
const SPAN = 3.3; // how far the corona reaches, in moon radii
const HELD_MS = 3200;
const LAP_MS = 10500;
/** The galaxy's heart, in the work map's own units (content/constellations.ts, HOME_SKY). */
const CORE = [806, 326];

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
const SUN_AT = [176, 157, 80, 26, 180, 180]; // degrees round from in front of us; past 90 it is behind
// The camera: how big the moon is (of the screen's height), and how far off its usual place.
const WIDE = { r: [0.34, 0.5, 0.275, 0.39, 0.225, 0.03], x: [0, 0.1, 0.02, 0, 0, 0], y: [0, 0.05, 0.09, 0, 0, 0] };
const SLIM = { r: [0.17, 0.235, 0.14, 0.2, 0.125, 0.02], x: [0, 0.06, 0.04, 0, 0, 0], y: [0, -0.045, 0.05, 0, 0, 0] };
const REST = SLIM.r[3];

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
      if (vs === STAR_VERT) gl.bindAttribLocation(p, 1, "o");
      gl.linkProgram(p);
      const at: Record<string, WebGLUniformLocation | null> = {};
      return { p, u: (n: string) => (n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n))) };
    };
    type Program = ReturnType<typeof make>;
    let made: Record<"land" | "craters" | "face" | "moon" | "tail" | "dots" | "glow", Program> | null = null;
    let state: "waiting" | "compiling" | "ready" | "failed" = "waiting";
    /** Gets the programs ready without holding anything up; true once they are. */
    const prepared = () => {
      if (state === "ready") return true;
      if (state === "failed") return false;
      if (!made) {
        made = { land: make(QUAD, LAND), craters: make(QUAD, CRATERS), face: make(QUAD, FACE), moon: make(QUAD, MOON), tail: make(TAIL_VERT, TAIL), dots: make(STAR_VERT, STAR), glow: make(QUAD, GLOW) };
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
    const heroBuf = gl.createBuffer();
    const COUNT = window.matchMedia("(pointer: coarse)").matches || innerWidth < 768 ? 4200 : 9000;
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
    let core = { x: 0, y: 0 };
    let unit = 1;
    const kinds = new Float32Array(21);
    const lit = new Float32Array(7);
    const marks = Array.from(slides[3].querySelectorAll<HTMLElement>(".moon-mark"));
    const words = slides.slice(1, 5).map((s) => s.querySelector<HTMLElement>("[data-words]"));
    const sheet = document.querySelector<HTMLElement>("[data-deck='work'] .cmap-sky");
    const map = document.querySelector<HTMLElement>("[data-deck='work'] .cmap");
    /** Where the moon is and how big, at a point in the story. */
    const place = (s: number) => {
      const cam = wide ? WIDE : SLIM;
      const tall = Math.min(h - head, w * (wide ? 0.6 : 1.9));
      return { r: key(cam.r, s) * tall, x: mid.x + key(cam.x, s) * tall, y: mid.y + key(cam.y, s) * tall };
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
      // The last slide is pinned, so it is its frame that says where it is on the page.
      tops = slides.map((el, i) => pageTop(i === 6 ? el.parentElement! : el) - head);
      mid = wide ? { x: Math.min(w * 0.72, w / 2 + 380), y: head + (h - head) * 0.5 } : { x: w / 2, y: head + (h - head) * 0.265 };
      // What is written on or under the moon goes where the moon will be on that slide.
      slides.forEach((el, i) => {
        if (i > 5) return;
        const { r, x: mx, y: my } = place(i);
        el.querySelectorAll<HTMLElement>("[data-moon-at]").forEach((m) => {
          const [x, y] = m.dataset.moonAt!.split(",").map(Number);
          m.style.left = `${mx + x * r - el.getBoundingClientRect().left}px`;
          m.style.top = `${my - head + y * r}px`;
        });
      });
      const box = sheet?.getBoundingClientRect();
      const vb = sheet?.querySelector("svg")?.viewBox.baseVal;
      if (box && vb) {
        unit = box.width / vb.width;
        // As it will stand once the slide is in place.
        const onto = (x: number, y: number) => ({ x: box.left + x * unit, y: box.top + scrollY - tops[5] + y * unit });
        core = onto(CORE[0], CORE[1]);
        const sums = Array.from({ length: 7 }, () => [0, 0, 0]);
        sheet!.querySelectorAll<HTMLElement>("[data-map-star]").forEach((c) => {
          const [x, y] = c.dataset.mapStar!.split(",").map(Number);
          const sum = sums[Number(c.dataset.fig)];
          if (sum) [x, y, 1].forEach((v, i) => (sum[i] += v));
        });
        sums.forEach(([x, y, n], i) => {
          const c = onto(x / (n || 1), y / (n || 1));
          kinds[i * 3] = c.x;
          kinds[i * 3 + 1] = c.y;
        });
      }
      readHero();
    };
    const rand = seeded(41);
    const seeds = new Float32Array(COUNT * 4).map(() => rand());
    gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    /** The hero's own stars, read as they are left, so the flight starts where they stand. */
    const readHero = () => {
      const pic = document.querySelector(".plough-3d");
      const b = pic?.getBoundingClientRect();
      if (!b) return;
      const stars = Array.from(pic!.querySelectorAll("[data-star]")).slice(0, 7);
      const from = new Float32Array(COUNT * 3);
      for (let i = 0; i < COUNT; i++) {
        const [a, c, , d] = seeds.subarray(i * 4, i * 4 + 4);
        const own = stars[i]?.getBoundingClientRect();
        if (own?.width) from.set([own.left + own.width / 2, own.top + own.height / 2 + scrollY, 1], i * 3);
        else {
          const t = ((a * 7.7) % 1) * Math.PI * 2;
          const k = Math.pow((c * 9.1) % 1, 0.8) * (0.5 + 1.1 * d * d);
          from.set([b.left + b.width * (0.5 + 0.6 * k * Math.cos(t)), b.top + scrollY + b.height * (0.45 + 0.75 * k * Math.sin(t)), 0], i * 3);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, heroBuf);
      gl.bufferData(gl.ARRAY_BUFFER, from, gl.STATIC_DRAW);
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
    let shown = -1; // where the sky is in the story; -1 until it first shows
    let speed = 0;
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
      const { moon, tail, dots, glow } = made;
      const goal = where();
      // The sky follows the scroll at its own pace, easing off and in: about two seconds a scene.
      const dt = Math.min(0.05, (now - last) / 1000);
      if (shown < 0 || still.matches) {
        shown = goal;
        speed = 0;
      } else if (goal !== shown || speed) {
        if (now - last < 6) return wake();
        const gap = goal - shown;
        const top = Math.max(0.62, Math.abs(gap) * 0.95);
        const pull = clamp(Math.abs(gap) * 2.6) * top * Math.sign(gap);
        speed += (pull - speed) * (1 - Math.exp(-dt * 5.5));
        shown += speed * dt;
        if (Math.abs(goal - shown) < 0.0015 && Math.abs(speed) < 0.02) {
          shown = goal;
          speed = 0;
        }
        shown = Math.min(6, Math.max(0, shown));
      }
      const s = shown;
      const going = s !== goal || now - movedAt < 220;
      const alive = !still.matches && s > 0 && s < 6;
      if (!going && alive && now - last < 31) return wake();
      last = now;

      const gone = Math.max(s, goal) > 0.002 && !("booting" in html.dataset);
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
      const foot = mid.y + REST * (h - head);
      const at = wide ? [] : words.map((el) => foot - (el?.getBoundingClientRect().top ?? h));
      words.forEach((el, i) => {
        if (el) el.style.maskImage = wide || at[i] < -44 ? "" : `linear-gradient(to bottom, transparent ${at[i].toFixed(0)}px, #000 ${(at[i] + 44).toFixed(0)}px)`;
      });
      if (Math.max(s, goal) <= 0.002 || s >= 5.999) {
        say("");
        if (going) wake();
        return;
      }

      // The marks belong to the lit moon: they come on, one by one, once it is there.
      marks.forEach((m, i) => (m.style.opacity = ramp(0.88 + i * 0.025, 0.93 + i * 0.025, 1 - Math.max(Math.abs(s - 3), Math.abs(goal - 3) * 0.6)).toFixed(3)));

      const time = still.matches ? 40 : (now / 1000) % 3600;
      const { r, x: ax, y: ay } = place(s);
      // At the end it draws away into the heart of the galaxy.
      const past = Math.max(0, scrollY - tops[5]);
      const back = ramp(4.05, 4.5, s);
      const x = lerp(ax, core.x, back);
      const y = lerp(ay, core.y - past, back);
      // The stars build it, and only then is it solid.
      const alpha = ramp(0.52, 0.94, s) * (1 - ramp(4.36, 4.46, s));
      const around = ((key(SUN_AT, s) + (still.matches ? 0 : 2.2 * Math.sin(time * 0.22) * (1 - ramp(2.6, 3.2, s)))) * Math.PI) / 180;
      const lean = 0.13 * Math.cos(around / 2);
      const sun = [Math.sin(around) * Math.cos(lean), Math.sin(lean), Math.cos(around) * Math.cos(lean)];
      const corona = ramp(3.66, 3.97, s);

      // The eclipse: the light is held, let go, and held again for the next task.
      let jewel = 0;
      if (corona < 0.9) since = now;
      else {
        const t = (now - since) % LAP_MS;
        jewel = still.matches ? 0.75 : ramp(HELD_MS, HELD_MS + 1500, t) * (1 - ramp(LAP_MS - 1700, LAP_MS - 300, t));
      }
      const cue = jewel;
      // The last bead of sun as it goes in, and all of it at once as it is let go.
      jewel = Math.max(jewel * (1 - ramp(4.5, 4.7, s)), 1.5 * ramp(3.6, 3.7, s) * (1 - ramp(3.74, 3.92, s)), 3 * ramp(4.02, 4.3, s));
      say(corona < 0.9 || s > 4.2 ? "" : still.matches ? "both" : cue > 0.25 ? "paid" : "held");

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // The galaxy's light, and the burst it opens with.
      const burst = ramp(4.1, 4.38, s) * (1 - ramp(4.42, 4.95, s));
      const galaxy = ramp(4.4, 4.98, s) * (1 - ramp(5.05, 5.7, s));
      if (galaxy > 0.003 || burst > 0.003) {
        const G = 560 * unit;
        gl.useProgram(glow.p);
        square();
        gl.uniform4f(glow.u("box"), (x / w) * 2 - 1, 1 - (y / h) * 2, (G / w) * 2, (G / h) * 2);
        gl.uniform1f(glow.u("alpha"), galaxy);
        gl.uniform1f(glow.u("flash"), still.matches ? 0 : burst);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // The comet: small and far off at first, it comes down past us and slows over the moon; then
      // it goes round behind, and the light goes with it.
      const inn = 1 - (1 - clamp((s - 1.16) / 0.84)) ** 3;
      const out = ramp(2, 2.72, s);
      const swing = lerp(-2.2, -0.05, out);
      const far = lerp(1.5, 1.06, out);
      const hang = { x: Math.cos(-2.2) * 1.5, y: Math.sin(-2.2) * 1.5 };
      const cx = x + r * (s < 2 ? lerp(-3.4, hang.x, inn) : Math.cos(swing) * far) + Math.sin(time * 0.21) * 3;
      const cy = y + r * (s < 2 ? lerp(-3.1, hang.y, inn) + 0.5 * Math.sin(Math.PI * inn) : Math.sin(swing) * far) + Math.sin(time * 0.33) * 2;
      const behind = out > 0.3;
      const angle = Math.PI + 0.2 + 0.35 * (1 - inn) - 0.5 * out;
      const dir = { x: Math.cos(angle), y: Math.sin(angle) };
      const long = Math.min(r * 3.1, w * 0.72) * lerp(0.3, 1, inn) * (1 - 0.45 * out);
      const light = ramp(1.16, 1.4, s) * (1 - ramp(2.5, 2.8, s)) * (1 + 0.5 * Math.sin(Math.PI * inn));
      const comet = () => {
        if (light < 0.003) return;
        gl.useProgram(tail.p);
        square();
        gl.uniform2f(tail.u("head"), cx, cy);
        gl.uniform2f(tail.u("along"), dir.x, dir.y);
        gl.uniform2f(tail.u("view"), w, h);
        gl.uniform1f(tail.u("len"), long);
        gl.uniform1f(tail.u("alpha"), Math.min(1.25, light));
        gl.uniform1f(tail.u("time"), time);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };

      if (behind) comet();
      if (alpha > 0.003) {
        const span = corona > 0 || jewel > 0.01 ? SPAN : 1.02;
        gl.useProgram(moon.p);
        square();
        gl.uniform4f(moon.u("box"), (x / w) * 2 - 1, 1 - (y / h) * 2, ((r * span) / w) * 2, ((r * span) / h) * 2);
        gl.uniform3f(moon.u("sun"), sun[0], sun[1], sun[2]);
        gl.uniform1f(moon.u("span"), span);
        gl.uniform1f(moon.u("px"), 0.9 / (r * dpr));
        gl.uniform1f(moon.u("alpha"), alpha);
        gl.uniform1f(moon.u("corona"), Math.max(corona, 0.001));
        gl.uniform1f(moon.u("jewel"), jewel);
        gl.uniform1f(moon.u("time"), time);
        gl.uniform1f(moon.u("earth"), 0.17 * (1 - ramp(1.2, 2.4, s)) + 0.012);
        gl.bindTexture(gl.TEXTURE_2D, surface);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (!behind) comet();

      // The stars, last: they are in front of everything they aren't behind.
      const open = Number(map?.dataset.fig ?? 0);
      for (let i = 0; i < 7; i++) {
        const want = i === open ? 1 : 0;
        lit[i] = still.matches ? want : lit[i] + (want - lit[i]) * (1 - Math.exp(-dt * 5));
        kinds[i * 3 + 2] = lit[i];
      }
      const seen = kinds.slice();
      for (let i = 0; i < 7; i++) seen[i * 3 + 1] -= past;
      gl.useProgram(dots.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, heroBuf);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.uniform2f(dots.u("view"), w, h);
      gl.uniform2f(dots.u("comet"), cx, cy);
      gl.uniform2f(dots.u("along"), dir.x, dir.y);
      gl.uniform2f(dots.u("core"), core.x, core.y - past);
      gl.uniform3f(dots.u("moon"), x, y, r);
      gl.uniform4f(dots.u("burn"), long, light, behind ? -1 : 1, alpha);
      gl.uniform1f(dots.u("dpr"), dpr);
      gl.uniform1f(dots.u("p"), s);
      gl.uniform1f(dots.u("time"), time);
      // The hero's stars stay where they were on screen as the page leaves from under them.
      gl.uniform1f(dots.u("scroll"), Math.min(scrollY, Math.max(tops[0], tops[1] - h + head)));
      gl.uniform1f(dots.u("jewel"), Math.min(jewel, 1.5));
      gl.uniform1f(dots.u("unit"), unit);
      gl.uniform1f(dots.u("words"), wide ? ramp(0.45, 0.9, s) * (1 - ramp(4.05, 4.4, s)) : 0);
      gl.uniform3fv(dots.u("kinds"), seen);
      gl.drawArrays(gl.POINTS, 0, COUNT);
      gl.disableVertexAttribArray(1);
      if (alive || going) wake();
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
      gl.deleteBuffer(heroBuf);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-[5] size-full" />;
}
