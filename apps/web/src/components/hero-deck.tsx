"use client";

import { useEffect } from "react";

/*
 * The home page's first two screens, the hero and the work map, turn like slides: one wheel
 * notch, swipe of a trackpad or arrow key goes from one to the other in a single glide, and each
 * lands whole under the header, never cropped. Past the work map, scrolling is as normal.
 *
 * Wheel and keys only: on touch screens the page scrolls as it always does. Trackpads keep
 * sending wheel events after a glide (momentum); those are swallowed until they stop, so a flick
 * never carries on past the work map. While the opening plays, the first wheel only skips it.
 */

const SETTLE_MS = 180;

export function HeroDeck() {
  useEffect(() => {
    const work = document.querySelector<HTMLElement>("[data-deck='work']");
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    if (!work) return;
    const html = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    const stop = () => {
      const pos = header ? getComputedStyle(header).position : "";
      const covered = header && (pos === "sticky" || pos === "fixed") ? header.getBoundingClientRect().height : 0;
      return Math.round(work.getBoundingClientRect().top + scrollY - covered);
    };
    let gliding = false;
    let lastWheel = 0;
    let unlock = 0;

    const go = (to: number) => {
      gliding = true;
      window.scrollTo({ top: to, behavior: still.matches ? "auto" : "smooth" });
      const done = () => {
        window.removeEventListener("scrollend", done);
        clearTimeout(unlock);
        // Wait for the trackpad to stop sending its momentum before letting go.
        const settle = () => {
          if (performance.now() - lastWheel < SETTLE_MS) unlock = window.setTimeout(settle, SETTLE_MS);
          else gliding = false;
        };
        settle();
      };
      window.addEventListener("scrollend", done);
      unlock = window.setTimeout(done, 1200);
    };

    /** Where a move in this direction should glide to, or null to scroll as normal. */
    const target = (down: boolean) => {
      const end = stop();
      const y = Math.round(scrollY);
      if (y < end - 2) return down ? end : 0; // between the two slides: finish the turn
      if (Math.abs(y - end) <= 2 && !down) return 0; // on the work map, going back up
      return null;
    };
    const opening = () => !!document.querySelector(".intro-stage") && !("introReveal" in html.dataset) && !document.getElementById("intro-off");

    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      lastWheel = performance.now();
      if (gliding || opening()) {
        e.preventDefault();
        return;
      }
      const to = target(e.deltaY > 0);
      if (to === null) return;
      e.preventDefault();
      go(to);
    };
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || el?.closest("input, textarea, select, [contenteditable]")) return;
      const down = e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey);
      const up = e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey);
      if (!down && !up) return;
      // Space presses a focused button or link; leave it to them.
      if (e.key === " " && el?.closest("button, a, summary, [role='button']")) return;
      if (gliding || opening()) return e.preventDefault();
      const to = target(down);
      if (to === null) return;
      e.preventDefault();
      go(to);
    };

    // Capture, so these run before the opening's own skip listeners and see it still playing.
    window.addEventListener("wheel", wheel, { passive: false, capture: true });
    window.addEventListener("keydown", key, true);
    return () => {
      clearTimeout(unlock);
      window.removeEventListener("wheel", wheel, true);
      window.removeEventListener("keydown", key, true);
    };
  }, []);
  return null;
}
