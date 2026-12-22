"use client";

import { quoteFees } from "@boreal/core";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, MapPin, Monitor, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { Needles } from "@/components/plough-art";
import { VIEW_H, VIEW_W, stopsOf, type Constellation, type Stop, type TaskKindLabel } from "@/content/constellations";
import { moneyParts } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
 * Open work as a night sky (globals.css, "the constellation map"). Each figure is a kind of work and
 * every star in it is a sample task of that kind.
 *
 *   - Wide screens: the sky fills the screen. Every sample star glows softly, so it reads as
 *     something to point at. Hover or focus one and its card opens beside it, joined to the star by
 *     a leader line; its figure brightens. A tour lights each figure's featured star in turn, with
 *     a progress line and previous, pause and next. The stars are one keyboard stop: arrow keys
 *     move between them, Tab goes on to the open card.
 *   - Phones: the sky is a picture above a row of every sample's card that you swipe; the figure of
 *     the card in the middle lights up.
 *   - The tour always plays. It holds only while the pointer rests on a star or its card, while
 *     keyboard focus is in the map, a few seconds after a swipe, and off screen or in a background
 *     tab; then it carries on. The pause button is the one way to stop it (WCAG 2.2.2). For people
 *     who ask for less motion it still moves on, but nothing glides or twinkles.
 *   - A card opens short: the moment someone needs this, the task and its pay. "Details" expands it.
 *   - The section has fixed proportions from the first paint: nothing shifts.
 */

// A faint, fixed scatter of background stars, the same on the server and in the browser.
const DUST = (() => {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 110 }, (_, i) => ({
    x: Math.round(rand() * VIEW_W),
    y: Math.round(rand() * VIEW_H),
    r: rand() > 0.85 ? 1.5 : 0.85,
    twinkle: i % 6 === 0,
    delay: Math.round(rand() * 5000),
  }));
})();

const DWELL_MS = 6500;
/** The leader, as on the hero's picture (components/plough-art.tsx): from the star's ring it runs
 *  out on a slant (45°) to a point above the card, then straight down into the card's top edge,
 *  `IN` px in from its near side. The card's near edge is GAP_X across from the star, its top
 *  GAP_Y below it (mirrored for a card to the west, or above). */
const GAP_X = 36;
const GAP_Y = 84;
const IN = 22;
const RING = 19;
const BEND = GAP_X + IN;
/** How long the figures take to draw in once seen (globals.css: .cmap-fig), and so how long a
 *  card waits before it may show. */
/** The galaxy takes shape first; its figures come up in it. */
const GALAXY_IN_MS = 1300;
const FIGURES_IN_MS = (n: number) => 900 + (n - 1) * 140;

const KIND_ICON = { Remote: Monitor, "In person": MapPin } satisfies Record<TaskKindLabel, typeof Monitor>;

export type MapLink = { href: string; label: string };

export function ConstellationMap({
  sky: skyIn,
  payTo = "worker",
  label,
  links,
  heading,
  galaxy,
  className,
}: {
  sky: Constellation[];
  /** Whose money the cards show: the worker's pay to them (80% of the price), or the buyer's price. */
  payTo?: "worker" | "buyer";
  /** The map's name, for screen readers: "Kinds of paid work". */
  label: string;
  /** Where a card leads, by kind of work. */
  links: Record<TaskKindLabel, MapLink>;
  /** The section's heading row, laid out above the sky. */
  heading?: React.ReactNode;
  /** On the home page the sky behind it is a galaxy (components/moon-story.tsx), drawn to this map's
   *  own units: the words stand over its corner, and only the open figure is joined up. */
  galaxy?: [number, number];
  className?: string;
}) {
  const [viewW, viewH] = galaxy ?? [VIEW_W, VIEW_H];
  // The samples' amounts are prices; a worker sees their share of each (quoteFees, the desk's split).
  const sky = useMemo(
    () => (payTo === "worker" ? skyIn.map((c) => ({ ...c, tasks: c.tasks.map((t) => ({ ...t, pay: quoteFees(t.pay).budget })) })) : skyIn),
    [skyIn, payTo],
  );
  const note = payTo === "worker" ? "to you" : "price";
  const stops = useMemo(() => stopsOf(sky), [sky]);
  // Where each figure's featured sample sits in `stops`: the tour's stations.
  const featured = useMemo(() => stops.flatMap((s, i) => (s.index === 0 ? [i] : [])), [stops]);
  const cardId = useId();

  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // The pointer resting on a star or the open card (not just anywhere on this full-screen section).
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [seen, setSeen] = useState(false);
  // Every figure has drawn in: only then does a card open, never over stars still arriving.
  const [ready, setReady] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const running = ready && !paused && !hovered && !focused && !touching && onScreen && !pageHidden;

  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // While a click or the tour is scrolling the phone row, the scroll listener leaves `active` alone.
  const pending = useRef<number | null>(null);
  const pendingTimer = useRef<number | undefined>(undefined);
  const smooth = useRef(true);
  const touchTimer = useRef<number | undefined>(undefined);

  // Less motion: the tour still moves on, but the phone row jumps instead of gliding.
  useEffect(() => {
    smooth.current = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return () => window.clearTimeout(touchTimer.current);
  }, []);

  /** A swipe holds the tour; it carries on a few seconds after the finger lifts. */
  const holdForTouch = useCallback(() => {
    window.clearTimeout(touchTimer.current);
    setTouching(true);
  }, []);
  const releaseTouch = useCallback(() => {
    window.clearTimeout(touchTimer.current);
    touchTimer.current = window.setTimeout(() => setTouching(false), 4000);
  }, []);

  // On screen (the tour runs, the stars twinkle) and seen once (the figures draw in).
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    // It starts (the figures drawing in, the tour, the breathing stars) once it has mostly come
    // on screen, so a slide turn on the way to it isn't also rendering and animating the map; it
    // stops once it has gone.
    const io = new IntersectionObserver(
      ([entry]) => {
        const mostly = entry.intersectionRatio >= 0.8 || entry.intersectionRect.height >= window.innerHeight * 0.7;
        if (!entry.isIntersecting) setOnScreen(false);
        else if (mostly) {
          setOnScreen(true);
          setSeen(true);
        }
      },
      { threshold: [0, 0.4, 0.5, 0.6, 0.65, 0.7, 0.75, 0.8, 0.9, 1] },
    );
    io.observe(el);
    const onVisibility = () => setPageHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  /** On phones, bring a card to the middle of the row: the row scrolls, never the page. */
  const scrollToCard = useCallback((i: number) => {
    const track = trackRef.current;
    const card = cardRefs.current[i];
    if (!track || !card || track.clientWidth === 0) return;
    pending.current = i;
    window.clearTimeout(pendingTimer.current);
    pendingTimer.current = window.setTimeout(() => (pending.current = null), 900);
    track.scrollTo({ left: card.offsetLeft - (track.clientWidth - card.clientWidth) / 2, behavior: smooth.current ? "smooth" : "instant" });
  }, []);

  const select = useCallback(
    (i: number) => {
      setActive(i);
      scrollToCard(i);
    },
    [scrollToCard],
  );

  /** The next or previous figure's featured sample. */
  const step = useCallback(
    (dir: 1 | -1) => {
      const fig = stops[active].constellation;
      const target = (fig + dir + sky.length) % sky.length;
      select(featured[target]);
    },
    [active, featured, select, sky.length, stops],
  );

  useEffect(() => {
    if (!seen || ready) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => setReady(true), still ? 0 : FIGURES_IN_MS(sky.length) + (galaxy ? GALAXY_IN_MS : 0));
    return () => window.clearTimeout(t);
  }, [seen, ready, sky.length, galaxy]);

  // Swiping the phone row picks the card nearest its middle, once per frame.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;
    const settle = () => {
      frame = 0;
      if (pending.current !== null || track.clientWidth === 0) return;
      const centre = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestD = Infinity;
      cardRefs.current.forEach((card, i) => {
        if (!card) return;
        const d = Math.abs(card.offsetLeft + card.clientWidth / 2 - centre);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      setActive((cur) => (cur === best ? cur : best));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(settle);
    };
    const onScrollEnd = () => {
      pending.current = null;
      // A swipe's momentum has settled: the tour carries on a few seconds later.
      releaseTouch();
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    track.addEventListener("scrollend", onScrollEnd);
    return () => {
      track.removeEventListener("scroll", onScroll);
      track.removeEventListener("scrollend", onScrollEnd);
      cancelAnimationFrame(frame);
    };
  }, [releaseTouch]);

  // The stars are one keyboard stop: arrows move through them in order, Home and End jump.
  const onStarKey = (e: React.KeyboardEvent, i: number) => {
    const n = stops.length;
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % n
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + n) % n
      : e.key === "Home" ? 0
      : e.key === "End" ? n - 1
      : null;
    if (to === null) return;
    e.preventDefault();
    setActive(to);
    starRefs.current[to]?.focus();
  };

  const stop = stops[active];
  const fig = sky[stop.constellation];
  const [sx, sy] = fig.points[stop.index];
  const px = sx / viewW;
  const py = sy / viewH;
  // The card opens on the side of the star with room: right of it in the west, left in the east;
  // below it in the upper sky, above it in the lower.
  const east = px > 0.58;
  const low = py > (galaxy ? 0.72 : 0.55) || (Boolean(galaxy) && east && py > 0.5);

  return (
    <section
      ref={rootRef}
      aria-roledescription="carousel"
      aria-label={label}
      data-running={running || undefined}
      data-galaxy={galaxy ? "" : undefined}
      data-fig={stop.constellation}
      data-seen={seen || undefined}
      data-ready={ready || undefined}
      data-live={onScreen || undefined}
      className={cn("cmap flex min-h-[calc(100svh-var(--header-h))] flex-col justify-center gap-6 py-12 lg:h-[calc(100svh-var(--header-h))] lg:gap-4 lg:py-10", className)}
      // Keyboard focus holds the tour; a mouse click on a control doesn't (the pointer already does).
      onFocus={(e) => e.target.matches(":focus-visible") && setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      {galaxy ? (
        <div className="cmap-words">
          {heading}
          {/* Wide screens: the open star's task, always in the same place, so nothing covers the sky. */}
          <div key={active} className="cmap-dock mt-7 max-lg:hidden" onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)} onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}>
            <SampleCard id={cardId} stop={stop} sky={sky} links={links} note={note} full className="min-h-[15.5rem]" />
          </div>
        </div>
      ) : (
        heading
      )}

      {/* The sky. On wide screens it takes the rest of the screen, at its own proportions; on phones it
          runs past the edges, a picture above the cards. */}
      <div className="cmap-stage -mx-5 overflow-x-clip sm:-mx-8 lg:mx-0 lg:min-h-0 lg:flex-1 lg:overflow-visible">
        <div className="cmap-sky relative mx-auto w-full max-lg:-mx-[20%] max-lg:w-[140%]" style={{ aspectRatio: `${viewW} / ${viewH}`, "--sky-ratio": viewW / viewH } as React.CSSProperties}>
          {/* Where the galaxy's clusters gather, one to each figure (components/moon-story.tsx). */}
          {galaxy && sky.flatMap((c, ci) => c.points.map(([x, y], i) => <span key={`${c.id}${i}`} hidden data-fig={ci} data-map-star={`${x},${y}`} />))}
          <svg viewBox={`0 0 ${viewW} ${viewH}`} className="absolute inset-0 block size-full overflow-visible" aria-hidden focusable="false">
            <defs>
              <radialGradient id="cmap-glow">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.5" />
                <stop offset="55%" stopColor="var(--primary)" stopOpacity="0.1" />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="cmap-soft">
                <stop offset="0%" stopColor="var(--foreground)" stopOpacity="0.45" />
                <stop offset="40%" stopColor="var(--primary)" stopOpacity="0.14" />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g className="text-foreground">
              {!galaxy && DUST.map((d, i) => (
                <circle
                  key={i}
                  cx={d.x}
                  cy={d.y}
                  r={d.r}
                  fill="currentColor"
                  className={d.twinkle ? "cmap-twinkle" : undefined}
                  opacity={d.r > 1 ? 0.4 : 0.2}
                  style={d.twinkle ? ({ "--d": `${d.delay}ms` } as React.CSSProperties) : undefined}
                />
              ))}
            </g>

            {/* The open star's marker: one ring that glides from star to star, as the hero's does
                (components/plough-art.tsx), with the leader's dashed ring round it. */}
            <g className="cmap-mark text-primary" style={{ transform: `translate(${sx}px, ${sy}px)` }}>
              <circle r={36} fill="url(#cmap-glow)" />
              <circle r={16} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1} />
              <circle r={RING} className="lead-ring" />
            </g>

            {sky.map((c, ci) => {
              const on = ci === stop.constellation;
              return (
                <g key={c.id} className="cmap-fig" data-on={on || undefined} style={{ "--i": ci } as React.CSSProperties}>
                  {c.lines.map(([a, b]) => (
                    <line
                      key={`${a}-${b}`}
                      className="cmap-line"
                      x1={c.points[a][0]}
                      y1={c.points[a][1]}
                      x2={c.points[b][0]}
                      y2={c.points[b][1]}
                      strokeWidth={1.25}
                      strokeLinecap="round"
                    />
                  ))}
                  {c.points.map(([x, y], pi) => {
                    const lit = on && pi === stop.index;
                    return (
                      <g key={pi} className="cmap-star" data-lit={lit || undefined} style={{ "--d": `${((ci * 7 + pi * 3) % 11) * 410}ms` } as React.CSSProperties}>
                        {/* Every sample star breathes a soft light: something to point at. */}
                        <circle cx={x} cy={y} r={pi === 0 ? 20 : 15} fill="url(#cmap-soft)" className="cmap-breath" />
                        <g className={lit ? "text-primary" : "text-foreground"}>
                          <Needles x={x} y={y} r={lit ? 11 : pi === 0 ? 8.5 : 6.5} />
                        </g>
                      </g>
                    );
                  })}
                  <text x={c.label[0]} y={c.label[1]} className="cmap-label max-lg:hidden">
                    {c.name}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Wide screens: every star is a button. One keyboard stop, arrows between stars. */}
          <div role="group" aria-label={`${label}: use the arrow keys to move between samples`} className="absolute inset-0 max-lg:hidden">
            {stops.map((s, i) => {
              const c = sky[s.constellation];
              const [x, y] = c.points[s.index];
              return (
                <button
                  key={i}
                  ref={(el) => {
                    starRefs.current[i] = el;
                  }}
                  type="button"
                  tabIndex={i === active ? 0 : -1}
                  aria-label={`${s.task.title}. ${c.name}, ${c.kind.toLowerCase()}, ${moneyParts(s.task.pay).main} ${note}, estimated. Example.`}
                  aria-controls={cardId}
                  aria-current={i === active || undefined}
                  onPointerEnter={(e) => {
                    if (e.pointerType !== "mouse") return;
                    setActive(i);
                    setHovered(true);
                  }}
                  onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                  onKeyDown={(e) => onStarKey(e, i)}
                  className="cmap-hit absolute size-9 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full outline-none"
                  style={{ left: `${px100(x / viewW)}%`, top: `${px100(y / viewH)}%` }}
                />
              );
            })}
          </div>

          {/* Wide screens: the open star's card, beside it. A new box for each star, so a card
              appearing elsewhere never counts as content moving (CLS). */}
          {galaxy ? (
            <p
              key={active}
              aria-hidden
              className="cmap-tip absolute z-10 flex max-lg:hidden"
              data-east={px > 0.8 || undefined}
              style={{ top: `${px100(py)}%`, ...(px > 0.8 ? { right: `calc(${px100(1 - px)}% + 1.75rem)` } : { left: `calc(${px100(px)}% + 1.75rem)` }) }}
            >
              {stop.task.title}
              <span className="text-primary tabular-nums">{moneyParts(stop.task.pay).main}</span>
            </p>
          ) : (
            <div
              key={active}
              className="cmap-pop absolute z-10 w-[21rem] max-lg:hidden"
              data-east={east || undefined}
              data-low={low || undefined}
              style={
                {
                  "--lead-x": `${GAP_X}px`,
                  "--lead-y": `${GAP_Y}px`,
                  ...(east ? { right: `calc(${px100(1 - px)}% + ${GAP_X}px)` } : { left: `calc(${px100(px)}% + ${GAP_X}px)` }),
                  ...(low ? { bottom: `calc(${px100(1 - py)}% + ${GAP_Y}px)` } : { top: `calc(${px100(py)}% + ${GAP_Y}px)` }),
                } as unknown as React.CSSProperties
              }
              onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
              onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
            >
              {/* The leader: from the marker's dashed ring on a slant, then straight into the card,
                  ending in a dot. */}
              <svg aria-hidden className="cmap-lead" width={BEND} height={GAP_Y} viewBox={`0 0 ${BEND} ${GAP_Y}`}>
                <path d={`M${RING * Math.SQRT1_2} ${RING * Math.SQRT1_2}L${BEND} ${BEND}L${BEND} ${GAP_Y}`} pathLength={1} className="lead-line" />
                <circle cx={BEND} cy={GAP_Y} r={2.5} className="lead-dot" />
              </svg>
              <SampleCard id={cardId} stop={stop} sky={sky} links={links} note={note} />
            </div>
          )}
        </div>
      </div>

      {/* Phones: every sample's card in a row you swipe. */}
      <div
        ref={trackRef}
        className="cmap-track relative -mx-5 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto overscroll-x-contain px-5 sm:-mx-8 sm:px-8 lg:hidden"
        onPointerDown={(e) => e.pointerType !== "mouse" && holdForTouch()}
        onPointerUp={(e) => e.pointerType !== "mouse" && releaseTouch()}
        onPointerCancel={releaseTouch}
      >
        {stops.map((s, i) => (
          <SampleCard
            key={i}
            ref={(el) => {
              cardRefs.current[i] = el;
            }}
            stop={s}
            sky={sky}
            links={links}
            note={note}
            active={i === active}
            slide={`${i + 1} of ${stops.length}`}
            className="w-[85%] shrink-0 snap-center sm:w-[22rem]"
          />
        ))}
      </div>

      {/* Where the tour is, and its controls. */}
      <div className="cmap-tour flex items-center justify-center gap-4 sm:gap-6">
        <p className="flex items-baseline gap-3 whitespace-nowrap font-mono text-sm tabular-nums text-muted-foreground" aria-hidden>
          <span>
            <span className="text-foreground">{String(stop.constellation + 1).padStart(2, "0")}</span> / {String(sky.length).padStart(2, "0")}
          </span>
          <span className="hidden w-52 truncate text-xs tracking-[0.14em] uppercase sm:inline-block">{fig.name}</span>
        </p>
        <span aria-hidden className="relative h-px w-16 overflow-hidden bg-foreground/15 sm:w-36">
          <span
            key={stop.constellation}
            className="cmap-progress absolute inset-0 origin-left bg-primary"
            style={{ "--dwell": `${DWELL_MS}ms` } as React.CSSProperties}
            onAnimationEnd={() => step(1)}
          />
        </span>
        <div className="flex items-center gap-2">
          <MapButton label="Previous kind of work" onClick={() => step(-1)}>
            <ChevronLeft className="size-4" />
          </MapButton>
          <MapButton label={paused ? "Play the tour" : "Pause the tour"} onClick={() => setPaused((p) => !p)}>
            {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
          </MapButton>
          <MapButton label="Next kind of work" onClick={() => step(1)}>
            <ChevronRight className="size-4" />
          </MapButton>
        </div>
      </div>
      {/* Announced only when the tour isn't moving on its own. */}
      <p className="sr-only" aria-live={running ? "off" : "polite"} aria-atomic>
        {`${fig.name}: ${stop.task.title}, ${moneyParts(stop.task.pay).main} ${note}, estimated. Example.`}
      </p>
    </section>
  );
}

/** A percentage with two decimals, so the server and the browser write the same style. */
const px100 = (f: number) => Math.round(f * 10000) / 100;

function SampleCard({
  ref,
  id,
  stop,
  sky,
  links,
  active,
  slide,
  note,
  full,
  className,
}: {
  ref?: React.Ref<HTMLElement>;
  id?: string;
  stop: Stop;
  sky: Constellation[];
  links: Record<TaskKindLabel, MapLink>;
  active?: boolean;
  /** In the phone row: "3 of 35". */
  slide?: string;
  /** What the amount is: "to you" or "price". */
  note: string;
  /** All of it shown, with nothing to open. */
  full?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const c = sky[stop.constellation];
  const Icon = KIND_ICON[c.kind];
  const link = links[c.kind];
  const pay = moneyParts(stop.task.pay);
  const offRow = Boolean(slide && !active);
  return (
    <article
      ref={ref}
      id={id}
      role={slide ? "group" : undefined}
      aria-roledescription={slide ? "slide" : undefined}
      aria-label={slide}
      data-active={active || undefined}
      data-open={open || undefined}
      className={cn("cmap-card relative flex flex-col rounded-lg border px-4 py-3.5", className)}
    >
      <div className="flex items-center justify-between gap-3 font-mono text-[10px] tracking-[0.14em] uppercase">
        <span className="flex items-center gap-2 text-primary">
          <Icon className="size-3.5 text-primary" aria-hidden />
          {c.name}
        </span>
        <span className="text-muted-foreground/80">Example</span>
      </div>
      {/* The moment someone needs it, first: that is what the card is for. */}
      <p className="mt-2.5 text-sm leading-snug text-balance text-foreground/85">{c.when}</p>
      <div className="mt-3 flex items-end justify-between gap-4 border-t border-dashed border-foreground/12 pt-3">
        <h3 className="text-sm leading-snug font-normal text-muted-foreground">{stop.task.title}</h3>
        <p className="flex shrink-0 items-baseline gap-1.5">
          <span className="text-xl leading-none font-light tracking-[-0.025em] tabular-nums text-primary">{pay.main}</span>
          <span className="font-mono text-[11px] text-muted-foreground">{pay.aside ? `${pay.aside} ${note}, est.` : `${note}, est.`}</span>
        </p>
      </div>
      <div id={detailsId} className="cmap-more" hidden={!open && !full}>
        <div className="flex flex-col gap-3 pt-4">
          <p className="text-sm leading-relaxed text-foreground/85">{stop.task.brief}</p>
          {stop.task.stake && (
            <p className="flex items-baseline gap-2 text-sm text-foreground/85">
              <span className="font-mono text-[11px] tracking-[0.14em] text-primary uppercase">Protects</span>
              {stop.task.stake}
            </p>
          )}
          <Link
            href={link.href}
            className="group inline-flex w-fit items-center gap-1.5 rounded-sm text-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            tabIndex={offRow ? -1 : undefined}
          >
            {link.label}
            <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </div>
      </div>
      {!full && <button
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        tabIndex={offRow ? -1 : undefined}
        onClick={() => setOpen((o) => !o)}
        className="mt-3 -mb-1 inline-flex w-fit cursor-pointer items-center gap-1 rounded-sm py-1 font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        {open ? "Less" : "Details"}
        <ChevronDown className="cmap-chev size-3.5" aria-hidden />
      </button>}
    </article>
  );
}

function MapButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="tile grid size-11 cursor-pointer place-items-center rounded-lg border bg-background/40 text-foreground outline-none hover:bg-card focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <span aria-hidden className="contents">
        {children}
      </span>
    </button>
  );
}
