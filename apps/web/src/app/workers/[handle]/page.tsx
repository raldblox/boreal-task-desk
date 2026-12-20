import { TASK_KIND_LABEL } from "@boreal/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { HireAgain } from "@/components/hire-again";
import { LoadingPanel } from "@/components/loader";
import { BlockHeading, Container, Figure, PageHero, Panel } from "@/components/page";
import { attributeLabel } from "@/lib/format";
import { getDesk } from "@/server/desk";
import { When } from "@/components/when";

// A worker's public profile: only what boreal.work can prove from public tasks, each passed task
// linked to its accountability record. It exists only while the worker has it switched on; it
// isn't listed anywhere, so it's found by its link.

export const metadata: Metadata = {
  title: "Worker profile",
  description: "A verified worker's record on boreal.work: every figure comes from public task records.",
};

type Props = { params: Promise<{ handle: string }> };

const PROOF: Record<string, string> = {
  paypal: "A PayPal account PayPal has verified",
  concordium_id: "Concordium ID",
  concordium_account: "A Concordium account",
};

const month = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

async function Profile({ params }: Props) {
  await connection();
  const { handle } = await params;
  const p = await getDesk().publicProfile(handle);
  if (!p) notFound();
  return (
    <div className="flex flex-col gap-10">
      <Panel className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {/* Purpose as a track record: how much they checked, and for how many different people and businesses. */}
        <Figure label="Tasks passed" value={p.passed} hint={p.helped ? `For ${p.helped} ${p.helped === 1 ? "person or business" : "different people and businesses"}` : undefined} />
        <Figure label="Pass rate" value={p.passRate === null ? "—" : `${p.passRate}%`} hint={`${p.failed} failed`} />
        <Figure label="Lapsed or handed back" value={p.lapsed} />
        <Figure label="Overturned on dispute" value={p.overturnedAgainst + p.overturnedFor} hint={`${p.overturnedAgainst} passes reversed, ${p.overturnedFor} fails reversed`} />
      </Panel>

      <section className="grid gap-6 md:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm text-muted-foreground">Verified with</h2>
          <p>{p.proof ? PROOF[p.proof] : "Not verified yet"}</p>
          <p className="text-xs text-muted-foreground">On boreal.work since {month.format(new Date(`${p.since}-01T00:00:00Z`))}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm text-muted-foreground">Kinds of work</h2>
          <p>
            {TASK_KIND_LABEL.remote}: {p.kinds.remote} · {TASK_KIND_LABEL.in_person}: {p.kinds.inPerson}
          </p>
          {p.areas.length > 0 && <p className="text-xs text-muted-foreground">Areas: {p.areas.join(" · ")}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-sm text-muted-foreground">Proven for tasks that needed it</h2>
          <p>{p.attributes.length ? p.attributes.map(attributeLabel).join(" · ") : "None asked yet"}</p>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <BlockHeading title="Passed tasks" description="Each one opens its accountability record: what was asked, how it was checked and paid, and its hash." />
        {p.tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No public task passed yet.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {p.tasks.map((t) => (
              <li key={t.id}>
                <Link href={`/tasks/${t.id}/record`} className="flex flex-col gap-1 px-5 py-4 transition-colors hover:bg-primary-soft/30">
                  <p className="line-clamp-2 text-sm">{t.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {TASK_KIND_LABEL[t.kind]}
                    {t.area ? ` · ${t.area}` : ""} · Passed <When date={t.passedAt} />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Panel className="flex flex-col gap-4 p-5 md:p-6">
        <BlockHeading as="h3" title="Work with them again" />
        {p.hireInvites ? (
          <HireAgain target={{ handle: p.handle }} signInNext={`/workers/${p.handle}`} />
        ) : (
          <p className="text-sm text-muted-foreground">They aren&apos;t taking invitations right now.</p>
        )}
      </Panel>
    </div>
  );
}

export default function WorkerProfilePage(props: Props) {
  return (
    <>
      <PageHero
        kicker="Worker profile"
        title="A record built from proof"
        lede={<p>Every figure here comes from public task records boreal.work keeps and hashes. Nothing personal: no name, no contact details, no private work.</p>}
      />
      <Container className="pb-20">
        <Suspense fallback={<LoadingPanel />}>
          <Profile {...props} />
        </Suspense>
      </Container>
    </>
  );
}
