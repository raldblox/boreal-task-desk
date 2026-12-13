import { ChevronLeft, ExternalLink, Info, ListChecks, SlidersHorizontal, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CopyBlock } from "@/components/copy-block";
import { IntegrationMark, Rich } from "@/components/integration-guide";
import { NextSteps } from "@/components/next-steps";
import { Container, Kicker, MoreLink, PAGE_TOP } from "@/components/page";
import { MCP_URL, SITE } from "@/content/agent-guide";
import {
  CLAUDE_DESKTOP_CONFIG,
  FIRST_PROMPT_REMOTE,
  getIntegration,
  INTEGRATIONS,
  KEY_BY_HAND,
  KEY_BY_HAND_POWERSHELL,
  type Step,
} from "@/content/integrations";

// One client's setup guide. The content is in content/integrations.ts.

export function generateStaticParams() {
  return INTEGRATIONS.map((i) => ({ client: i.slug }));
}

export async function generateMetadata({ params }: PageProps<"/agents/[client]">): Promise<Metadata> {
  const { client } = await params;
  const i = getIntegration(client);
  if (!i) return {};
  return {
    title: `${i.name} setup guide`,
    description: i.description,
    alternates: { canonical: `/agents/${i.slug}` },
  };
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="flex flex-col">
      {steps.map((step, n) => {
        const last = n === steps.length - 1;
        return (
          <li key={step.title} className="relative grid grid-cols-[2rem_minmax(0,1fr)] gap-4 pb-9 last:pb-0">
            {!last && <span aria-hidden className="absolute top-9 bottom-1 left-[15px] w-px bg-border" />}
            <span className="grid size-8 place-items-center rounded-full border border-primary/50 font-mono text-xs font-semibold tabular-nums text-primary">
              {n + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-3 pt-1 text-sm leading-relaxed text-muted-foreground">
              <h3 className="text-base font-medium text-foreground">
                <Rich text={step.title} />
              </h3>
              {step.body?.map((p) => (
                <p key={p}>
                  <Rich text={p} />
                </p>
              ))}
              {step.blocks?.map((b) => <CopyBlock key={b.label} label={b.label} text={b.text} />)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Block({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="flex scroll-mt-24 flex-col gap-4">
      <h2 id={id ? `${id}-title` : undefined} className="text-2xl font-light tracking-[-0.025em]">
        {title}
      </h2>
      {children}
    </section>
  );
}

// The slug is read inside <Suspense> (Cache Components); every guide is prerendered by
// generateStaticParams, so the fallback only shows for a moment on a slow navigation.
export default function IntegrationPage({ params }: PageProps<"/agents/[client]">) {
  return (
    <Suspense fallback={<main className="flex-1" />}>
      <IntegrationGuide params={params} />
    </Suspense>
  );
}

async function IntegrationGuide({ params }: { params: PageProps<"/agents/[client]">["params"] }) {
  const { client } = await params;
  const i = getIntegration(client);
  if (!i) notFound();

  const others = INTEGRATIONS.filter((o) => o.group === i.group && o.slug !== i.slug);

  return (
    <main className="flex-1">
      <Container className={`flex flex-col gap-8 pb-10 md:pb-12 ${PAGE_TOP}`}>
        <Link href="/agents/integrations" className="group inline-flex w-fit items-center gap-1 text-sm font-medium text-primary">
          <ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
          All integrations
        </Link>
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <span className="grid h-14 min-w-14 place-items-center rounded-2xl border bg-card px-3 text-foreground">
              <IntegrationMark logo={i.logo} className="size-7" />
            </span>
            <Kicker>{i.maker ? `${i.maker} · Integration` : "Integration"}</Kicker>
          </div>
          <h1 className="max-w-3xl text-4xl leading-[1.05] font-light tracking-[-0.035em] text-balance sm:text-5xl">Connect {i.name} to boreal.work</h1>
          <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">{i.tagline}</p>
        </div>
        {i.caveat && (
          <div className="flex max-w-3xl gap-3 rounded-2xl border bg-accent/60 p-4 text-sm leading-relaxed text-accent-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <Rich text={i.caveat} />
            </p>
          </div>
        )}
      </Container>

      <Container className="grid gap-12 pb-20 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-14">
          <div className="rise-in grid gap-8 rounded-3xl border bg-card/70 p-5 [--i:3] sm:grid-cols-2 sm:p-8">
            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="font-medium text-foreground">What you need first</h2>
              <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-muted-foreground marker:text-primary">
                {i.needs.map((n) => (
                  <li key={n}>
                    <Rich text={n} />
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="font-medium text-foreground">Where it goes</h2>
              <ul className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                {i.where.map((w) => (
                  <li key={w}>
                    <Rich text={w} />
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <Block id="setup" title="Set it up">
            <Steps steps={i.steps} />
          </Block>

          {i.slug === "claude-desktop" && (
            <Block id="config-route" title="The config-file route">
              <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
                <Rich text="For Claude Desktop only, through the `mcp-remote` bridge (it runs with `npx`, so Node.js must be installed). Before you have a key, the placeholder is ignored; afterwards, put the key in `BOREAL_AUTH` and restart Claude. The header is split as `Authorization:${BOREAL_AUTH}` because spaces inside `args` break on Windows." />
              </p>
              <CopyBlock label="Claude Desktop config" text={CLAUDE_DESKTOP_CONFIG} />
            </Block>
          )}

          {i.firstPrompt && (
            <Block id="first-prompt" title="A first prompt to try">
              <p className="text-sm leading-relaxed text-muted-foreground">
                It drafts a task and shows you the total. Nothing is funded until you say so. A task is in person, somewhere a person goes, or
                remote, done from a screen anywhere.
              </p>
              <CopyBlock label="in-person first prompt" text={i.firstPrompt} />
              <CopyBlock label="remote first prompt" text={FIRST_PROMPT_REMOTE} />
            </Block>
          )}

          <Block id="check" title={i.check.title}>
            <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">
              {i.check.body?.map((p) => (
                <p key={p}>
                  <Rich text={p} />
                </p>
              ))}
            </div>
          </Block>

          <Block id="troubleshooting" title="If something goes wrong">
            <dl className="divide-y rounded-2xl border bg-card/70">
              {i.troubleshooting.map((t) => (
                <div key={t.problem} className="grid gap-1 p-4 text-sm leading-relaxed sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-6 sm:p-5">
                  <dt className="font-medium text-foreground">
                    <Rich text={t.problem} />
                  </dt>
                  <dd className="text-muted-foreground">
                    <Rich text={t.fix} />
                  </dd>
                </div>
              ))}
            </dl>
          </Block>

          <Block id="key-by-hand" title="Get a key yourself">
            <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
              <Rich text="For clients that need the key before they connect, or when you'd rather not wait on a chat. The first call returns `approveUrl`, `code` and `pollToken`. Open the link and approve, then run the second call every few seconds: it answers `pending`, then `approved` with `key`, exactly once. Keep the `pollToken` secret; whoever holds it collects the key." />
            </p>
            {KEY_BY_HAND.map((b) => (
              <CopyBlock key={b.label} label={b.label} text={b.text} />
            ))}
            <details className="text-sm text-muted-foreground">
              <summary className="w-fit cursor-pointer text-primary marker:text-primary">Windows PowerShell</summary>
              <div className="mt-3">
                <CopyBlock label={KEY_BY_HAND_POWERSHELL.label} text={KEY_BY_HAND_POWERSHELL.text} />
              </div>
            </details>
          </Block>
        </div>

        <aside className="flex flex-col gap-8 text-sm leading-relaxed text-muted-foreground">
          <div className="flex flex-col gap-3">
            <p className="font-medium text-foreground">How the key works</p>
            <ol className="flex list-decimal flex-col gap-2 pl-5 marker:text-primary">
              <li>
                <Rich text="Your agent connects without a key and calls `request_link`." />
              </li>
              <li>You open the link it sends, log in with PayPal, set its limits and approve.</li>
              <li>
                <Rich text="It calls `check_link` and gets its key, once. boreal.work keeps only a hash." />
              </li>
              <li>
                <Rich text="Every request after that carries `Authorization: Bearer bk_…`." />
              </li>
            </ol>
            <p>
              Pause it, change its limits or revoke the key on My account → Agents. <Link href="/agents#approve" className="font-medium text-primary underline underline-offset-2">What you decide when you approve</Link>
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-medium text-foreground">The server</p>
            <code className="font-mono text-xs break-all text-foreground">{MCP_URL}</code>
            <p>Streamable HTTP. The agent guide is at <a href="/agents.md" className="font-medium text-primary underline underline-offset-2">{SITE.replace(/^https?:\/\//, "")}/agents.md</a>.</p>
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-medium text-foreground">Checked against</p>
            <ul className="flex flex-col gap-1.5">
              {i.docs.map((d) => (
                <li key={d.href}>
                  <a href={d.href} className="inline-flex items-center gap-1.5 text-foreground hover:text-primary">
                    {d.label}
                    <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {others.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-medium text-foreground">Others like it</p>
              <ul className="flex flex-col gap-1">
                {others.map((o) => (
                  <li key={o.slug}>
                    <Link href={`/agents/${o.slug}`} className="flex items-center gap-2.5 rounded-lg py-1 text-foreground hover:text-primary">
                      <span className="grid w-5 place-items-center">
                        <IntegrationMark logo={o.logo} className="size-4" />
                      </span>
                      {o.name}
                    </Link>
                  </li>
                ))}
              </ul>
              <MoreLink href="/agents/integrations" className="mt-1">
                All integrations
              </MoreLink>
            </div>
          )}
        </aside>
      </Container>
      <Container className="pb-16 md:pb-20">
        <NextSteps
          title="Connected? Here's what comes next"
          steps={[
            { href: "/me?tab=integrations", icon: SlidersHorizontal, title: "Set its limits", description: "Pause it, change what it may spend per task and per day, or revoke its key." },
            { href: "/rules", icon: ListChecks, title: "Write checks that pass", description: "What a brief may ask, and how the reviewer reads each check." },
            { href: "/business", icon: Users, title: "Let it run your team", description: "Your agent can post private tasks to your own people and follow them on the board." },
          ]}
        />
      </Container>
    </main>
  );
}
