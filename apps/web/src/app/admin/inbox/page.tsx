import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { setMessageStatus } from "@/app/admin/actions";
import { AdminForm } from "@/components/admin/admin-form";
import { Section } from "@/components/admin/parts";
import { LoadingPanel } from "@/components/loader";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/server/admin";
import { getDesk } from "@/server/desk";
import { When } from "@/components/when";

// The contact form's messages (/contact). Reply by email from your own mail client, then close the
// message with a note for the audit log. Closed messages are deleted a year after closing.

export const metadata: Metadata = { title: "Inbox · admin", robots: { index: false } };

const TOPIC: Record<string, string> = {
  business: "Commissioning checks",
  agents: "Connecting an agent",
  work: "Working on tasks",
  press: "Press or partnership",
  other: "Something else",
};

async function Messages({ status }: { status: "open" | "closed" }) {
  await requireAdmin();
  const list = await getDesk().adminContactMessages(status);
  if (list.length === 0) {
    return <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">{status === "open" ? "No open messages." : "No closed messages."}</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {list.map((m) => (
        <li key={m.id} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="font-medium">
                {m.name}
                {m.company && <span className="font-normal text-muted-foreground"> · {m.company}</span>}
              </p>
              <a href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to boreal.work")}`} className="w-fit text-sm break-all text-primary underline-offset-4 hover:underline">
                {m.email}
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">{TOPIC[m.topic] ?? m.topic}</Badge>
              <span className="whitespace-nowrap"><When date={m.createdAt} /></span>
            </div>
          </div>
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{m.message}</p>
          <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-3">
            <p className="text-xs text-muted-foreground">
              {m.source && <>Sent from {m.source}</>}
              {m.closedAt && (
                <>
                  {m.source ? " · " : ""}Closed <When date={m.closedAt} /> by {m.closedBy}
                </>
              )}
            </p>
            <AdminForm
              action={setMessageStatus.bind(null, m.id, status === "open" ? "closed" : "open")}
              label={status === "open" ? "Close" : "Reopen"}
              variant="outline"
              confirm={status === "open" ? "Close this message. It is deleted a year from now." : "Put this message back in the open inbox."}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function InboxPage({ searchParams }: PageProps<"/admin/inbox">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Mail className="size-5 text-primary" /> Inbox
        </h1>
        <p className="text-sm text-muted-foreground">Messages from the contact form. Reply by email, then close each one with a note.</p>
      </div>
      <Suspense fallback={<LoadingPanel />}>
        <Inbox searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Inbox({ searchParams }: { searchParams: PageProps<"/admin/inbox">["searchParams"] }) {
  const status = (await searchParams).status === "closed" ? "closed" : "open";
  return (
    <>
      <nav className="flex gap-2 text-sm">
        {(["open", "closed"] as const).map((s) => (
          <Link
            key={s}
            href={s === "open" ? "/admin/inbox" : "/admin/inbox?status=closed"}
            aria-current={s === status ? "page" : undefined}
            className={s === status ? "rounded-md bg-primary-soft px-3 py-1.5 font-medium text-primary-soft-foreground" : "rounded-md px-3 py-1.5 text-muted-foreground hover:text-foreground"}
          >
            {s === "open" ? "Open" : "Closed"}
          </Link>
        ))}
      </nav>
      <Section title={status === "open" ? "Waiting for a reply" : "Closed"}>
        <Messages status={status} />
      </Section>
    </>
  );
}
