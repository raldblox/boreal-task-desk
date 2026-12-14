"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CONTACT } from "@/content/contact";

/**
 * Filters the FAQ as you type: every answer whose question or text has all the words stays, and
 * opens; sections with nothing left hide. The answers are server-rendered <details>, so this only
 * toggles `hidden` and `open` on them, and with JavaScript off the page still lists everything.
 */
export function FaqSearch() {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<number | null>(null);
  const opened = useRef(new Set<HTMLDetailsElement>());

  useEffect(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const items = Array.from(document.querySelectorAll<HTMLDetailsElement>("[data-faq-item]"));
    let shown = 0;
    for (const item of items) {
      const text = item.textContent?.toLowerCase() ?? "";
      const hit = words.every((w) => text.includes(w));
      item.hidden = !hit;
      if (hit) shown++;
      // Open what matches while searching; close only what the search opened.
      if (words.length && hit && !item.open) {
        item.open = true;
        opened.current.add(item);
      } else if ((!words.length || !hit) && opened.current.has(item)) {
        item.open = false;
        opened.current.delete(item);
      }
    }
    for (const section of document.querySelectorAll<HTMLElement>("[data-faq-section]")) {
      section.hidden = !section.querySelector("[data-faq-item]:not([hidden])");
    }
    setMatches(words.length ? shown : null);
  }, [query]);

  return (
    <div className="flex flex-col gap-2">
      <label className="relative block">
        <span className="sr-only">Search the questions</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search: paid, fee, PayPal, dispute, team…"
          className="h-12 w-full rounded-full border bg-background pr-4 pl-11 text-base outline-none transition-shadow placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20"
        />
      </label>
      <p aria-live="polite" className="min-h-5 px-4 text-sm text-muted-foreground">
        {matches === null ? null : matches > 0 ? (
          `${matches} ${matches === 1 ? "answer" : "answers"}`
        ) : (
          <>
            Nothing matches yet.{" "}
            <a href={CONTACT.page} className="font-medium text-primary underline-offset-4 hover:underline">
              Ask a person
            </a>{" "}
            and we&apos;ll answer, then add it here.
          </>
        )}
      </p>
    </div>
  );
}
