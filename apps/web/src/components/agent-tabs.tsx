"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type AgentTab = {
  /** The tab's hash (#claude-code). */
  id: string;
  /** Older hashes that open it too (#claude). */
  aliases?: string[];
  name: string;
  logo: React.ReactNode;
  panel: React.ReactNode;
};

/**
 * One getting-started guide per agent, as tabs that follow the URL's hash, so /agents#hermes opens
 * Hermes and old links keep working. Every panel stays in the HTML (only hidden), so an agent reading
 * the page, or someone without script, still gets every command.
 */
export function AgentTabs({ tabs, label }: { tabs: AgentTab[]; label: string }) {
  const [active, setActive] = useState(tabs[0].id);
  const root = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const fromHash = useCallback(() => {
    const hash = window.location.hash.slice(1);
    const tab = tabs.find((t) => t.id === hash || t.aliases?.includes(hash));
    if (!tab) return;
    setActive(tab.id);
    // The panel was hidden when the browser looked for the hash, so bring the guide into view here.
    requestAnimationFrame(() => (root.current?.closest("section") ?? root.current)?.scrollIntoView({ block: "start" }));
  }, [tabs]);

  useEffect(() => {
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [fromHash]);

  function choose(id: string, focus = false) {
    setActive(id);
    history.replaceState(null, "", `#${id}`);
    if (focus) buttons.current[tabs.findIndex((t) => t.id === id)]?.focus();
  }

  function onKey(e: React.KeyboardEvent, i: number) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (e.key === "Home") choose(tabs[0].id, true);
    else if (e.key === "End") choose(tabs[tabs.length - 1].id, true);
    else if (step) choose(tabs[(i + step + tabs.length) % tabs.length].id, true);
    else return;
    e.preventDefault();
  }

  return (
    <div ref={root} className="flex scroll-mt-24 flex-col gap-6">
      <div role="tablist" aria-label={label} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {tabs.map((tab, i) => {
          const on = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={on}
              aria-controls={`panel-${tab.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => choose(tab.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                "flex h-14 shrink-0 items-center gap-2.5 rounded-xl border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-primary/60 bg-primary/10 text-foreground" : "bg-card/60 text-muted-foreground hover:border-foreground/25 hover:text-foreground",
              )}
            >
              {tab.logo}
              <span className="whitespace-nowrap">{tab.name}</span>
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} hidden={tab.id !== active}>
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
