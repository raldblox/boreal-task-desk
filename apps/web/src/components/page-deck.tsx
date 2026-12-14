"use client";

import { useEffect, useRef, useState } from "react";

/*
 * The home page turns like a deck of slides: each section marked data-deck="<name>" fills the
 * screen under the header, and one wheel notch, trackpad swipe or key (arrows, Page Up/Down,
 * Space) glides from one whole slide to the next, never stopping part-way. A slide a little
 * taller than the screen (a short laptop) shows its rest in one glide, then turns; a much taller
 * one scrolls as normal until near its end. Past the last slide the
 * footer scrolls as normal.
 *
 * Wheel and keys only: on touch screens the page scrolls as it always does. Trackpads keep
 * sending wheel events after a glide (momentum); those are swallowed until they stop, so a flick
 * turns one slide, not three. While the home opening plays, the first wheel only skips it.
 *
 * The rail on the right shows which slide this is, names each on hover, and goes to one on click.
 * The last slide is the footer, which rises over the finale like a cover.
 */

const SETTLE_MS = 180;
/** A slide with more than this share of a screen still hidden scrolls as normal; with less, the
 *  rest is brought into view in one glide, and the next move turns to the next slide. */
const MOST = 0.85;

export type DeckSlide = { id: string; label: string };

export function PageDeck({ slides }: { slides: DeckSlide[] }) {
  const [current, setCurrent] = useState(0);
  const goTo = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    const els = slides.map((s) => document.querySelector<HTMLElement>(`[data-deck='${s.id}']`));
    if (els.some((e) => !e)) return;
    const sections = els as HTMLElement[];
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const html = document.documentElement;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    const covered = () => {
      const pos = header ? getComputedStyle(header).position : "";
      return header && (pos === "sticky" || pos === "fixed") ? header.getBoundingClientRect().height : 0;
    };
    /** Where an element sits on the page, from its layout box (transforms, like the finale's as
     *  the footer covers it, don't move it). */
    const pageTop = (el: HTMLElement) => {
      let y = 0;
      for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
      return y;
    };
    /** Where each slide starts and ends, in page scroll positions with the header accounted for. */
    const layout = () => {
      const c = covered();
      return sections.map((el) => {
        const top = pageTop(el);
        return { top: Math.round(top - c), bottom: Math.round(top + el.offsetHeight) };
      });
    };
    const at = (spots: { top: number }[]) => {
      const y = scrollY + 2;
      let i = 0;
      spots.forEach((s, k) => {
        if (s.top <= y) i = k;
      });
      return i;
    };

    let gliding = false;
    let lastWheel = 0;
    let unlock = 0;
    let glide = 0;
    // The glide: our own, slow at both ends (the browser's smooth scroll starts and stops hard),
    // a little longer for longer distances.
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const go = (to: number) => {
      gliding = true;
      cancelAnimationFrame(glide);
      clearTimeout(unlock);
      const from = scrollY;
      const done = () => {
        // Wait for the trackpad to stop sending its momentum before letting go.
        const settle = () => {
          if (performance.now() - lastWheel < SETTLE_MS) unlock = window.setTimeout(settle, SETTLE_MS);
          else gliding = false;
        };
        settle();
      };
      if (still.matches || Math.abs(to - from) < 2) {
        window.scrollTo({ top: to, behavior: "instant" });
        return done();
      }
      const ms = Math.min(1300, 850 + Math.abs(to - from) * 0.25);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        window.scrollTo({ top: from + (to - from) * ease(t), behavior: "instant" });
        if (t < 1) glide = requestAnimationFrame(step);
        else done();
      };
      glide = requestAnimationFrame(step);
    };
    goTo.current = (i) => go(layout()[i].top);

    /** Where a move in this direction should glide to, or null to scroll as normal. */
    const target = (down: boolean): number | null => {
      const spots = layout();
      const i = at(spots);
      const y = Math.round(scrollY);
      const s = spots[i];
      const view = innerHeight;
      if (y < spots[0].top - 2) return down ? spots[0].top : null;
      if (down) {
        const left = s.bottom - (y + view); // how much of this slide is still below the screen
        if (left > view * MOST) return null; // a long slide: read on
        if (left > 2) return y + left; // show the rest of it first
        return i + 1 < spots.length ? spots[i + 1].top : null; // past the last slide: the footer
      }
      const into = y - s.top; // how far into this slide the screen is
      if (into > view * MOST) return null; // a long slide: read back up
      if (into > 2) return s.top;
      return i > 0 ? spots[i - 1].top : null;
    };
    const opening = () => !!document.querySelector(".intro-stage") && !("introReveal" in html.dataset) && !document.getElementById("intro-off");

    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      // Inside something that scrolls on its own (a list, a dialog), leave the wheel to it.
      if ((e.target as Element | null)?.closest?.("[data-deck-free], [role='dialog']")) return;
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
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || el?.closest("input, textarea, select, [contenteditable], [role='dialog']")) return;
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

    // The footer rises over the finale like a cover: the finale holds still under it (moved down
    // as far as the page has scrolled past it) and sinks back a little (globals.css, .finale).
    const finale = document.querySelector<HTMLElement>("[data-finale]");
    const footer = document.querySelector<HTMLElement>("footer[data-deck='footer']");
    const wide = window.matchMedia("(min-width: 64rem)");
    const cover = () => {
      if (!finale || !footer) return;
      if (!wide.matches) {
        finale.style.removeProperty("--cover");
        finale.style.removeProperty("--cover-y");
        return;
      }
      const room = innerHeight - covered();
      const over = Math.min(Math.max(innerHeight - footer.getBoundingClientRect().top, 0), room);
      finale.style.setProperty("--cover-y", String(Math.round(over)));
      finale.style.setProperty("--cover", (over / room).toFixed(3));
    };

    // Which slide is up, for the rail.
    let frame = 0;
    const track = () => {
      // In step with the scroll itself, so the covered finale never lags a frame behind.
      cover();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const spots = layout();
        const mid = scrollY + innerHeight / 2;
        let i = 0;
        spots.forEach((s, k) => {
          if (s.top <= mid) i = k;
        });
        setCurrent(i);
      });
    };
    track();

    // Capture, so these run before the opening's own skip listeners and see it still playing.
    window.addEventListener("wheel", wheel, { passive: false, capture: true });
    window.addEventListener("keydown", key, true);
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", track);
    return () => {
      clearTimeout(unlock);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(glide);
      window.removeEventListener("wheel", wheel, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
    };
  }, [slides]);

  return (
    <nav aria-label="Sections of this page" className="deck-rail fixed top-1/2 right-5 z-40 hidden -translate-y-1/2 lg:block xl:right-8">
      <ol className="flex flex-col items-end gap-1">
        {slides.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => goTo.current(i)}
              aria-label={s.label}
              aria-current={i === current ? "true" : undefined}
              className="deck-dot group flex h-7 items-center justify-end gap-3 outline-none"
            >
              <span className="deck-label font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">{s.label}</span>
              <span className="deck-tick block h-px w-3 bg-foreground/35" />
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
