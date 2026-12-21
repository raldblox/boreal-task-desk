import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AccountMenu } from "@/components/account-menu";
import { BorealLogo } from "@/components/brand";
import { Container } from "@/components/page";
import { buttonVariants } from "@/components/ui/button";
import { MobileMenu } from "@/components/mobile-menu";
import { NavLinks } from "@/components/nav-links";
import { PoweredBy } from "@/components/powered-by";
import { GUIDE_FACTS, LIVE_SITE, NETWORK, SITE } from "@/content/agent-guide";
import { workerHandle } from "@/lib/format";
import { currentAdmin } from "@/server/admin";
import { concordiumFirst } from "@/server/audience";
import { demoMoney, getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";
import { CONTACT } from "@/content/contact";

async function Account() {
  const worker = await workerFromSession();
  if (!worker) {
    return (
      <Link href="/signin" className={buttonVariants({ className: "group gap-2" })}>
        Sign in
        <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
    );
  }
  // The header is on every page: if the database is down, show the account link without the handle
  // rather than taking the whole page down with it.
  const [profile, admin] = await Promise.all([
    getDesk()
      .getWorker(worker)
      .catch(() => null),
    // Only allowlisted operators see the way into /admin; for everyone else it stays invisible.
    currentAdmin().catch(() => null),
  ]);
  return <AccountMenu handle={profile ? workerHandle(profile.pseudonym) : null} admin={Boolean(admin)} />;
}

/** The testnet notice, inside the sticky header so it stays in view. Short on phones. */
function TestnetBanner() {
  if (!demoMoney()) return null;
  const rails = [GUIDE_FACTS.paypal && "the PayPal sandbox", GUIDE_FACTS.concordiumRail && "Concordium testnet tokens", GUIDE_FACTS.nearRail && "USDC on NEAR testnet"]
    .filter(Boolean)
    .join(" and ") || "test money";
  return (
    <p data-testnet-banner className="h-7 truncate border-t border-white/6 bg-primary/8 px-4 py-1.5 text-center text-xs leading-4 font-medium text-primary">
      <span className="sm:hidden">Testnet: never real money.</span>
      <span className="hidden sm:inline">Testnet: payments here use {rails}, never real money.</span>
      {SITE !== LIVE_SITE && (
        <>
          {" "}
          <a href={LIVE_SITE} className="underline underline-offset-2 hover:text-foreground">
            Go to the live site
          </a>
        </>
      )}
    </p>
  );
}

export function SiteHeader() {
  return (
    <header data-site-header className="sticky top-0 z-40 border-b border-white/8 bg-[rgb(3_11_13/0.82)] text-foreground">
      <Container className="flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6 xl:gap-8">
          <BorealLogo />
          <nav aria-label="Main" className="hidden items-center gap-1 text-sm lg:flex">
            <NavLinks />
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <Suspense fallback={<div className="h-10 w-24" />}>
            <Account />
          </Suspense>
          {/* It reads the path to mark the current page, which is only known at request time. */}
          <Suspense fallback={<div className="size-10 lg:hidden" />}>
            <MobileMenu />
          </Suspense>
        </div>
      </Container>
      <TestnetBanner />
    </header>
  );
}

const FOOTER = [
  {
    heading: "Agents",
    links: [
      { href: "/agents", label: "Connect your agent" },
      { href: "/agents#claude", label: "Claude" },
      { href: "/agents#hermes", label: "Hermes Agent" },
      { href: "/agents/integrations", label: "All integrations" },
      { href: "/team", label: "Our agents" },
      { href: "/agents.md", label: "Agent guide" },
      { href: "/skill.md", label: "SKILL.md" },
      { href: "/llms.txt", label: "llms.txt" },
    ],
  },
  {
    heading: "Get it checked",
    links: [
      { href: "/check", label: "Get a place checked" },
      { href: "/check/sample", label: "Sample report" },
      { href: "/post", label: "Post a task" },
      { href: "/business", label: "For companies" },
      { href: "/verify", label: "Verify a record" },
    ],
  },
  { heading: "Earn", links: [{ href: "/opportunities", label: "Find work" }, { href: "/tasks", label: "Open tasks" }, { href: "/me", label: "My account" }, { href: "/signin", label: "Log in" }] },
  { heading: "boreal.work", links: [{ href: "/features", label: "Features" }, { href: "/faq", label: "FAQ" }, { href: "/rules", label: "Rulebook" }, { href: "/roadmap", label: "Roadmap" }, { href: "/status", label: "Status" }, { href: "/privacy", label: "Privacy" }, { href: "/terms", label: "Terms" }, { href: CONTACT.page, label: "Contact us" }] },
];

/** The site's footer. `cover` is the home page's copy: the deck's last slide, set right after the
 *  finale so it can rise over it (app/page.tsx); the layout's own copy then hides (globals.css). */
export function SiteFooter({ cover = false }: { cover?: boolean }) {
  const about = concordiumFirst()
    ? "A verified person goes and looks, for you or your AI agent. The money is held in CCD until their evidence passes review."
    : "A verified person goes and looks, for you or your AI agent. The money is held until their evidence passes review.";
  return (
    <footer
      data-deck={cover ? "footer" : undefined}
      data-cover={cover || undefined}
      // Inside <main> on the home page, so it says what it is itself.
      role={cover ? "contentinfo" : undefined}
      className="site-footer relative z-10 mt-auto flex flex-col"
    >
      <Container className="flex flex-1 flex-col gap-12 py-14 lg:gap-14 lg:py-16">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex max-w-xl flex-col gap-5">
            <BorealLogo />
            <p className="text-3xl font-light tracking-[-0.03em] text-balance lg:text-4xl">Send a real person. Pay only for proof.</p>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{about}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/check" className={buttonVariants({ className: "group gap-2" })}>
              Get a place checked
              <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link href="/opportunities" className={buttonVariants({ variant: "outline", className: "group gap-2" })}>
              Find work
              <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 border-t border-white/10 pt-10 sm:grid-cols-4 lg:grid-cols-[repeat(4,1fr)_1.4fr]">
          {FOOTER.map((column) => (
            <nav key={column.heading} aria-label={column.heading} className="flex flex-col gap-3 text-sm">
              <p className="font-mono text-[11px] tracking-[0.14em] text-primary uppercase">{column.heading}</p>
              {column.links.map((link) => (
                // Plain <a>: /status and agents.md are always-fresh pages and route handlers.
                <a key={link.href} href={link.href} className="w-fit text-muted-foreground transition-colors hover:text-foreground">
                  {link.label}
                </a>
              ))}
            </nav>
          ))}
          {/* Which providers run this deployment: named here once, not in every hero. */}
          <PoweredBy className="col-span-2 sm:col-span-4 lg:col-span-1" />
        </div>

        <div className="mt-auto flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>boreal.work · {NETWORK === "testnet" ? "Testnet: never real money." : "Live site."}</p>
          <nav aria-label="Legal" className="flex gap-5">
            <a href="/status" className="hover:text-foreground">Status</a>
            <a href="/privacy" className="hover:text-foreground">Privacy</a>
            <a href="/terms" className="hover:text-foreground">Terms</a>
          </nav>
        </div>
      </Container>
    </footer>
  );
}
