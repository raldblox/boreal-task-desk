import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { createTeam } from "@/app/teams/actions";
import { BlockHeading, EmptyState, MoreLink, Panel } from "@/components/page";
import { TeamActionForm } from "@/components/team-forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { money, when } from "@/lib/format";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

import { HireWaiting, ProfileSettings } from "./hire-section";

// My account's Team tab: the teams you're on, the team work given to you, and starting a team.

const ROLE = { owner: "Owner", manager: "Manager", member: "Member" } as const;

export async function MyTeams() {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") redirect("/signin");
  const desk = getDesk();
  const [teams, work, profile] = await Promise.all([desk.listTeams(worker), desk.myTeamWork(worker), desk.getWorker(worker)]);
  const canStart = Boolean(profile?.hasPayPal);
  return (
    <div className="flex flex-col gap-10">
      <HireWaiting workerId={worker.workerId} />
      {work.length > 0 && (
        <section className="flex flex-col gap-4">
          <BlockHeading title="Given to you" description="Team tasks assigned to you, soonest due first." />
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {work.map(({ task, team }) => (
              <li key={task.id}>
                <Link href={`/teams/${task.teamId}/tasks/${task.id}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-primary-soft/30">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="line-clamp-1 text-sm">{task.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {team} · Due {when(task.deadline)} · {task.status === "claimed" ? "Yours to do now" : "Coming to you once it's paid for and checked"}
                    </p>
                  </div>
                  <span className="text-lg font-light tabular-nums">{money(task.budget)}</span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <BlockHeading
          title="Your teams"
          description="Bring your own people: post work only your team sees, give it to someone, and follow it to done. Your agent can run it for you too."
        />
        {teams.length === 0 ? (
          <EmptyState title="You're not on a team yet">
            Someone running a team sends you an invite link. Or start your own below.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {teams.map((t) => (
              <li key={t.id}>
                <Link href={`/teams/${t.id}`} className="flex items-center justify-between gap-4 rounded-2xl border bg-card p-5 transition-colors hover:border-primary/50">
                  <div className="flex flex-col gap-1">
                    <p className="text-lg font-light">{t.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {ROLE[t.role]} · {t.members} {t.members === 1 ? "person" : "people"}
                      {t.closed && " · Closed"}
                    </p>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Panel className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-light tracking-[-0.025em]">Start a team</h2>
          <p className="max-w-[62ch] text-sm text-muted-foreground">
            For a business that wants its own people on boreal.work. You pay for the team&apos;s tasks with PayPal, the money is held until
            the work passes, and each person is paid in full. Same fee as any task.
          </p>
        </div>
        {canStart ? (
          <TeamActionForm action={createTeam} label="Start the team" pendingLabel="Starting…" variant="default" size="default">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="team-name">Team name</Label>
                <Input id="team-name" name="name" required minLength={2} maxLength={80} placeholder="Field team" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="team-you">Your name on the team</Label>
                <Input id="team-you" name="displayName" required maxLength={60} placeholder="Your first name" />
              </div>
            </div>
          </TeamActionForm>
        ) : (
          <p className="text-sm text-muted-foreground">
            Log in with PayPal first: a team&apos;s tasks are paid from that PayPal account. <MoreLink href="/signin?next=/me?tab=team">Log in with PayPal</MoreLink>
          </p>
        )}
      </Panel>

      <ProfileSettings workerId={worker.workerId} />
    </div>
  );
}
