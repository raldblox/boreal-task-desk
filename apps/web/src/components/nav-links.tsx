"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

// One way in for each audience: get something checked (people and businesses), earn (workers),
// and connect an agent (builders). The rest is in the footer.
export const NAV = [
  { href: "/check", label: "Get a check" },
  { href: "/post", label: "Post a task" },
  { href: "/opportunities", label: "Earn" },
  { href: "/agents", label: "For agents" },
  { href: "/business", label: "Business" },
];

/** The main nav links: a clear tint on hover, and the current section stays highlighted. */
export function NavLinks() {
  // The path is only known at request time: prerender the plain links, then mark the current one.
  return (
    <Suspense fallback={<Links pathname={null} />}>
      <CurrentLinks />
    </Suspense>
  );
}

function CurrentLinks() {
  return <Links pathname={usePathname()} />;
}

function Links({ pathname }: { pathname: string | null }) {
  return (
    <>
      {NAV.map((item) => {
        const current = pathname !== null && (pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              // The current page is marked by its colour and a hairline under it, not a filled pill.
              "relative rounded-md px-3 py-2 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              "after:absolute after:inset-x-3 after:-bottom-[13px] after:h-px after:bg-primary after:opacity-0 after:transition-opacity",
              current ? "text-foreground after:opacity-100" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
