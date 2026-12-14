import { Bot, Briefcase, HandCoins, MessageCircle, Plus, Search } from "lucide-react";
import type { Metadata } from "next";

import { FaqHashOpener } from "@/components/faq-hash-opener";
import { FaqSearch } from "@/components/faq-search";
import { NextSteps } from "@/components/next-steps";
import { Container, LinkTile, PageHero } from "@/components/page";
import { questions } from "@/content/faq";

export const metadata: Metadata = {
  title: "FAQ and help",
  description: "New to boreal.work? Plain answers on what it is, earning from tasks, getting paid, posting work, teams, AI agents, fees and privacy.",
  alternates: { canonical: "/faq" },
};

// The questions live in src/content/faq.tsx, each with a fixed id, so other pages link straight
// to an answer (/faq#when-paid) and FaqHashOpener opens it. A first-time visitor starts from the
// three paths at the top, or searches; "New here" answers come first.
export default function FaqPage() {
  const sections = questions();
  return (
    <main className="flex-1">
      <PageHero
        kicker="FAQ and help"
        title="Questions, answered plainly"
        lede="New here? Start with what you came to do, or search. Every answer is written so you don't need to know anything about AI, crypto or how sites like this work."
      />
      <Container className="flex flex-col gap-6 pt-10">
        <div className="grid gap-4 md:grid-cols-3">
          <LinkTile href="#doing-tasks" icon={HandCoins} title="I want to earn" description="How to start, what tasks are like, and when you're paid." />
          <LinkTile href="#posting-tasks" icon={Briefcase} title="I need something done" description="How posting works, what it costs, and running your own team." />
          <LinkTile href="#ai-agents" icon={Bot} title="I use an AI assistant" description="Let it post tasks for you, within limits you set." />
        </div>
        <div className="max-w-2xl">
          <FaqSearch />
        </div>
      </Container>
      <Container className="grid gap-10 py-10 md:py-14 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-16">
        <FaqHashOpener />
        <nav aria-label="FAQ sections" className="hidden lg:block">
          <ul className="sticky top-28 flex flex-col gap-2 text-sm">
            {sections.map((s) => (
              <li key={s.title}>
                <a href={`#${slug(s.title)}`} className="text-muted-foreground transition-colors hover:text-foreground">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex max-w-3xl flex-col gap-12">
          {sections.map((section) => (
            <section key={section.title} id={slug(section.title)} data-faq-section className="flex scroll-mt-28 flex-col gap-4">
              <h2 className="text-2xl font-light tracking-[-0.025em]">{section.title}</h2>
              <div className="flex flex-col divide-y border-y">
                {section.items.map(({ id, q, a }) => (
                  <details key={id} id={id} data-faq-item className="group scroll-mt-28 py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                      {q}
                      <Plus aria-hidden className="size-4 shrink-0 text-primary transition-transform duration-300 ease-out group-open:rotate-45" />
                    </summary>
                    <div className="max-w-[68ch] pt-3 leading-7 text-foreground/85">{a}</div>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      </Container>
      <Container className="pb-16 md:pb-20">
        <NextSteps
          title="Ready, or still unsure?"
          steps={[
            { href: "/tasks", icon: Search, title: "Find paid work", description: "Open tasks, remote or in person, with the pay already held." },
            { href: "/business", icon: Briefcase, title: "Get something done", description: "Post a task, run your own team, or let your AI assistant post." },
            { href: "/contact", icon: MessageCircle, title: "Ask a person", description: "A question this page doesn't answer? A person at boreal.work replies by email." },
          ]}
        />
      </Container>
    </main>
  );
}

function slug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
