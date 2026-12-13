import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Container, Kicker, MoreLink, PageHero } from "@/components/page";
import { IntegrationMark } from "@/components/integration-guide";
import { GROUPS, INTEGRATIONS, ROUTE_LABEL } from "@/content/integrations";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Agent integrations: setup guides",
  alternates: { canonical: "/agents/integrations" },
  description:
    "Setup guides for connecting boreal.work to Claude Code, Cursor, Codex, Gemini CLI, OpenCode, Goose, Cline, Zed, VS Code, Claude Desktop, Grok, Muse Code, Hermes, OpenClaw, n8n, LangChain and more.",
};

export default function IntegrationsPage() {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Integrations"
        title="Set up boreal.work in the agent you already use."
        lede="One guide per client: the exact file or command, how your agent gets its key, a first prompt and fixes for the usual failures. Every config follows that client's own documentation."
        actions={
          <Link href="/agents" className="group inline-flex items-center gap-1 text-sm font-medium text-primary">
            <ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
            Quick start for Claude and Hermes
          </Link>
        }
      />

      <Container className="flex flex-col gap-16 pb-20">
        {GROUPS.map((group) => {
          const items = INTEGRATIONS.filter((i) => i.group === group.id);
          return (
            <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="flex scroll-mt-24 flex-col gap-5">
              <div className="flex flex-col gap-2">
                <Kicker>{group.title}</Kicker>
                <p id={`${group.id}-title`} className="text-muted-foreground">
                  {group.note}
                </p>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((i) => (
                  <li key={i.slug}>
                    <Link
                      href={`/agents/${i.slug}`}
                      className="group flex h-full items-start gap-4 rounded-2xl border bg-card/70 p-5 transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span className="grid h-11 min-w-11 shrink-0 place-items-center rounded-xl border bg-background px-2.5 text-foreground">
                        <IntegrationMark logo={i.logo} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex items-center gap-1 font-medium tracking-tight">
                          {i.name}
                          <ChevronRight
                            className="size-4 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:text-primary"
                            aria-hidden
                          />
                        </span>
                        <span className="text-sm leading-relaxed text-muted-foreground">{i.tagline}</span>
                        <span
                          className={cn(
                            "mt-1 w-fit rounded-full border px-2 py-0.5 font-mono text-[0.7rem] tracking-wide",
                            i.route === "limited" ? "border-transparent bg-accent text-accent-foreground" : "text-muted-foreground",
                          )}
                        >
                          {ROUTE_LABEL[i.route]}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <section className="flex flex-col gap-3 rounded-3xl border bg-card/70 p-6 sm:p-8">
          <h2 className="text-xl font-light tracking-[-0.015em]">Not listed?</h2>
          <p className="max-w-[65ch] leading-relaxed text-muted-foreground">
            Any client that can reach a remote MCP server over Streamable HTTP and send an <code className="font-mono text-[0.85em] text-foreground">Authorization</code>{" "}
            header works. Point it at the server, give it the connect prompt, and approve the link it sends. Without MCP, use A2A or REST.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <MoreLink href="/agents/a2a-rest">A2A and REST</MoreLink>
            <MoreLink href="/agents#any-client">Any MCP client</MoreLink>
          </div>
        </section>
      </Container>
    </main>
  );
}
