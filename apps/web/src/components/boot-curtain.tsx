"use client";

import { useLayoutEffect } from "react";
import { MARK_PATHS } from "@/components/brand";
import { BOOT_DUST_SCRIPT } from "@/components/boot-script";

/**
 * The opening: scattered light gathers into one point of truth, and goes out into the world. A
 * cloud of star dust turns slowly about the mark while light comes on along its seven needles,
 * west to east; the dust pours into the mark, light bursts from it and opens a horizon line, and
 * the dust flies out across the page, seven grains landing on the Plough's stars in the hero, so
 * the opening becomes the page rather than lifting off it. About two and a half seconds; the page
 * loads underneath the whole time. The dust is drawn on a canvas by BOOT_DUST_SCRIPT, inlined
 * after it so it starts with the first frame, not with hydration.
 *
 * The needles never move, turn or part (brand.md, "Logo"): only light changes on them. The dust,
 * the burst and the horizon line are illustration.
 *
 * Who sees it: the first full load of the home page in a tab, at its top. The decision is made
 * before first paint by BOOT_SCRIPT (boot-script.ts, in the root layout), which sets
 * html[data-boot="play"]; without it (no script, reduced motion, a later visit, a client-side
 * navigation) the curtain stays hidden (globals.css: "the curtain"). Any click, key, touch or
 * wheel lifts it at once.
 */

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
      <div className="boot-veil" />
      <div className="boot-figure">
        <svg viewBox="0 0 32 32" className="boot-mark" overflow="visible">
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
      {/* Sized by its script before hydration, so its width and height differ from the server's. */}
      <canvas id="boot-dust" className="boot-dust" suppressHydrationWarning />
      <script dangerouslySetInnerHTML={{ __html: BOOT_DUST_SCRIPT }} />
    </div>
  );
}
