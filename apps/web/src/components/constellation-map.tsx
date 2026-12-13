"use client";

import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Monitor, Pause, Play } from "lucide-react";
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
 *   - Wide screens: the sky fills the screen. Hover or focus any star and its card opens beside it,
 *     joined by a short hairline; its figure brightens. A slow tour lights each figure's featured
 *     star in turn, with a progress line and previous, pause and next. The stars are one keyboard
 *     stop: arrow keys move between them, Tab goes on to the open card's link.
 *   - Phones: the sky is a picture above a row of every sample's card that you swipe; the figure of
 *     the card in the middle lights up.
 *   - The tour holds while the pointer or keyboard focus is on the map, off screen and in a
 *     background tab, and starts paused for people who ask for less motion.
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

const KIND_ICON = { Remote: Monitor, "In person": MapPin } satisfies Record<TaskKindLabel, typeof Monitor>;

export type MapLink = { href: string; label: string };

export function ConstellationMap({
  sky,
  label,
  links,
  heading,
  className,
}: {
  sky: Constellation[];
  /** The map's name, for screen readers: "Kinds of paid work". */
  label: string;
  /** Where a card leads, by kind of work. */
  links: Record<TaskKindLabel, MapLink>;
  /** The section's heading row, laid out above the sky. */
  heading?: React.ReactNode;
  className?: string;
}) {
  const stops = useMemo(() => stopsOf(sky), [sky]);
  // Where each figure's featured sample sits in `stops`: the tour's stations.
  const featured = useMemo(() => stops.flatMap((s, i) => (s.index === 0 ? [i] : [])), [stops]);
  const cardId = useId();

  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [seen, setSeen] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const running = !paused && !hovered && !focused && onScreen && !pageHidden;

  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const starRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // While a click or the tour is scrolling the phone row, the scroll listener leaves `active` alone.
  const pending = useRef<number | null>(null);
  const pendingTimer = useRef<number | undefined>(undefined);
  const smooth = useRef(true);

  // Less motion: start paused, and move the row without gliding.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    smooth.current = !reduce.matches;
    if (reduce.matches) setPaused(true);
  }, []);

  // On screen (the tour runs, the stars twinkle) and seen once (the figures draw in).
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setOnScreen(entry.isIntersecting);
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: 0.3 },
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
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    track.addEventListener("scrollend", onScrollEnd);
    return () => {
      track.removeEventListener("scroll", onScroll);
      track.removeEventListener("scrollend", onScrollEnd);
      cancelAnimationFrame(frame);
    };
  }, []);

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
  const px = sx / VIEW_W;
  const py = sy / VIEW_H;
  // The card opens on the side of the star with room: right of it in the west, left in the east;
  // below it in the upper sky, above it in the lower.
  const east = px > 0.58;
  const low = py > 0.55;

  return (
    <section
      ref={rootRef}
      aria-roledescription="carousel"
      aria-label={label}
      data-running={running || undefined}
      data-seen={seen || undefined}
      data-live={onScreen || undefined}
      className={cn("cmap flex min-h-[calc(100svh-var(--header-h))] flex-col justify-center gap-6 py-12 lg:h-[calc(100svh-var(--header-h))] lg:gap-4 lg:py-10", className)}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHovered(false)}
      // Keyboard focus holds the tour; a mouse click on a control doesn't (the pointer already does).
      onFocus={(e) => e.target.matches(":focus-visible") && setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      {heading}

      {/* The sky. On wide screens it takes the rest of the screen, at its own proportions; on phones it
          runs past the edges, a picture above the cards. */}
      <div className="cmap-stage -mx-5 overflow-x-clip sm:-mx-8 lg:mx-0 lg:min-h-0 lg:flex-1 lg:overflow-visible">
        <div className="cmap-sky relative mx-auto aspect-[1200/520] w-full max-lg:-mx-[20%] max-lg:w-[140%]">
          <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="absolute inset-0 block size-full overflow-visible" aria-hidden focusable="false">
            <defs>
              <radialGradient id="cmap-glow">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.5" />
                <stop offset="55%" stopColor="var(--primary)" stopOpacity="0.1" />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g className="text-foreground">
              {DUST.map((d, i) => (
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
                      <g key={pi} className="cmap-star" data-lit={lit || undefined}>
                        {lit && (
                          <g key={`halo-${active}`} className="cmap-halo">
                            <circle cx={x} cy={y} r={36} fill="url(#cmap-glow)" />
                            <circle cx={x} cy={y} r={16} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeWidth={1} className="text-primary" />
                          </g>
                        )}
                        <g className={lit ? "text-primary" : "text-foreground"}>
                          <Needles x={x} y={y} r={lit ? 10 : pi === 0 ? 8 : 5.5} />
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
                  aria-label={`${s.task.title}. ${c.name}, ${c.kind.toLowerCase()}, ${moneyParts(s.task.pay).main} estimated. Example.`}
                  aria-controls={cardId}
                  aria-current={i === active || undefined}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                  onKeyDown={(e) => onStarKey(e, i)}
                  className="cmap-hit absolute size-9 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full outline-none"
                  style={{ left: `${px100(x / VIEW_W)}%`, top: `${px100(y / VIEW_H)}%` }}
                />
              );
            })}
          </div>

          {/* Wide screens: the open star's card, beside it. A new box for each star, so a card
              appearing elsewhere never counts as content moving (CLS). */}
          <div
            key={active}
            className="cmap-pop absolute z-10 w-[21rem] max-lg:hidden"
            data-east={east || undefined}
            data-low={low || undefined}
            style={{
              ...(east ? { right: `calc(${px100(1 - px)}% + 26px)` } : { left: `calc(${px100(px)}% + 26px)` }),
              ...(low ? { bottom: `calc(${px100(1 - py)}% - 22px)` } : { top: `calc(${px100(py)}% - 22px)` }),
            }}
          >
            <span aria-hidden className="cmap-tie" />
            <SampleCard id={cardId} stop={stop} sky={sky} links={links} />
          </div>
        </div>
      </div>

      {/* Phones: every sample's card in a row you swipe. */}
      <div
        ref={trackRef}
        className="cmap-track relative -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-5 sm:-mx-8 sm:px-8 lg:hidden"
        onPointerDown={(e) => e.pointerType === "touch" && setPaused(true)}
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
            active={i === active}
            slide={`${i + 1} of ${stops.length}`}
            className="w-[85%] shrink-0 snap-center sm:w-[22rem]"
          />
        ))}
      </div>

      {/* Where the tour is, and its controls. */}
      <div className="flex items-center justify-center gap-4 sm:gap-6">
        <p className="flex items-baseline gap-3 font-mono text-sm tabular-nums text-muted-foreground" aria-hidden>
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
        {`${fig.name}: ${stop.task.title}, ${moneyParts(stop.task.pay).main} estimated. Example.`}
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
  className?: string;
}) {
  const c = sky[stop.constellation];
  const Icon = KIND_ICON[c.kind];
  const link = links[c.kind];
  const pay = moneyParts(stop.task.pay);
  return (
    <article
      ref={ref}
      id={id}
      role={slide ? "group" : undefined}
      aria-roledescription={slide ? "slide" : undefined}
      aria-label={slide}
      data-active={active || undefined}
      className={cn("cmap-card flex flex-col gap-4 rounded-2xl border bg-card/90 p-5 backdrop-blur-sm", className)}
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-2 font-mono font-medium tracking-[0.12em] text-muted-foreground uppercase">
          <Icon className="size-3.5 text-primary" aria-hidden />
          {c.name}
        </span>
        <span className="rounded-full border px-2 py-0.5 text-muted-foreground">Example</span>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-4">
          <h3 className="text-lg leading-snug font-normal tracking-tight">{stop.task.title}</h3>
          <p className="flex shrink-0 items-baseline gap-1.5">
            <span className="text-2xl font-light tracking-[-0.025em] tabular-nums text-primary">{pay.main}</span>
            <span className="font-mono text-xs text-muted-foreground">{pay.aside ? `${pay.aside} est.` : "est."}</span>
          </p>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{stop.task.brief}</p>
      </div>
      {stop.task.stake && <p className="border-t pt-3 text-sm text-foreground/85">{stop.task.stake}</p>}
      <Link
        href={link.href}
        className="group inline-flex w-fit items-center gap-1.5 rounded-sm text-sm font-medium text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        tabIndex={slide && !active ? -1 : undefined}
      >
        {link.label}
        <ArrowRight className="size-4 transition-transform duration-300 ease-out group-hover:translate-x-0.5" aria-hidden />
      </Link>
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
