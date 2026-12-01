import type { Metadata } from "next";
import { Suspense } from "react";

import { ContactForm } from "@/components/contact-form";
import { LoadingPanel } from "@/components/loader";
import { Container, PageHero } from "@/components/page";
import { CONTACT } from "@/content/contact";

export const metadata: Metadata = {
  title: "Contact",
  alternates: { canonical: "/contact" },
  description: "Talk to boreal.work about commissioning field checks, connecting an agent, or working on tasks. A person reads every message.",
};

export default function ContactPage() {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Contact"
        title="Talk to boreal.work."
        lede="Volume, coverage, an integration or a question about a task: tell us what you need. A person reads every message and replies by email."
      />
      <Container className="grid gap-10 pb-20 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
        <Suspense fallback={<LoadingPanel className="h-[34rem]" />}>
          <ContactForm />
        </Suspense>
        <aside className="flex flex-col gap-6 text-sm leading-relaxed text-muted-foreground">
          <div className="flex flex-col gap-1.5">
            <p className="font-medium text-foreground">For a task you&apos;re on</p>
            <p>Include the task&apos;s link. We never ask for your password, keys or ID documents.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="font-medium text-foreground">Elsewhere</p>
            <p>
              Send a direct message to{" "}
              <a href={CONTACT.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline-offset-4 hover:underline">
                {CONTACT.handle}
              </a>{" "}
              on X.
            </p>
          </div>
        </aside>
      </Container>
    </main>
  );
}
