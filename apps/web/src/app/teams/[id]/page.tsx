import { BOARD_COLUMNS, type BoardColumn, DeskError } from "@boreal/desk";
import { ArrowLeft, MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { archiveProject, createInvite, createProject, leaveTeam, postTeamTask, removeMember, revokeInvite, setRole } from "@/app/teams/actions";
import { Eyebrow } from "@/components/brand";
import { LoadingPanel } from "@/components/loader";
import { BlockHeading, Container, EmptyState, Fold, MoreLink, PAGE_TOP, Panel } from "@/components/page";
import { Select, TeamActionForm } from "@/components/team-forms";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { money, when } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

export const metadata: Metadata = { title: "Team", robots: { index: false, follow: false } };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ project?: string; person?: string }> };

const ROLE_LABEL = { owner: "Owner", manager: "Manager", member: "Member" } as const;
const COLUMN_HELP: Record<BoardColumn, string> = {
  todo: "Waiting for payment, being checked, or open to the team",
  in_progress: "Someone on the team is doing it",
  in_review: "The result is in and being judged",
  done: "Passed and paid",
  closed: "Failed, refused, cancelled or expired",
};

type Team = Awaited<ReturnType<ReturnType<typeof getDesk>["getTeam"]>>;
type Board = Awaited<ReturnType<ReturnType<typeof getDesk>["teamBoard"]>>;

function BoardCard({ teamId, item }: { teamId: string; item: Board[number] }) {
  return (
    <li>
      <Link
        href={`/teams/${teamId}/tasks/${item.id}`}
        className="flex flex-col gap-2 rounded-xl border bg-background p-4 transition-colors hover:border-primary/50"
      >
        <p className="line-clamp-2 text-sm leading-snug">{item.description}</p>
        <p className="text-lg font-light tabular-nums">{money(item.pay)}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{item.assignee ? item.assignee.name : "Unassigned"}</span>
          <span>Due {when(item.deadline)}</span>
          {item.project && <span>{item.project}</span>}
          {item.comments > 0 && (
            <span className="flex items-center gap-1">
              <MessageSquare className="size-3" aria-hidden /> {item.comments}
            </span>
          )}
        </div>
        {item.status === "awaiting_funding" && <Badge variant="outline" className="w-fit">Waiting for payment</Badge>}
        {item.awaitingYourReview && <Badge className="w-fit">Waiting for the poster&apos;s review</Badge>}
      </Link>
    </li>
  );
}

function BoardView({ team, board }: { team: Team; board: Board }) {
  const open = BOARD_COLUMNS.filter((c) => c.id !== "closed");
  const closed = board.filter((t) => t.column === "closed");
  if (board.length === 0) {
    return (
      <EmptyState title="No team tasks yet">
        {team.you.role === "member"
          ? "When your team posts a task for you or for the whole team, it shows up here."
          : "Post the first task below, or have your agent post one. Only your team sees it."}
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {open.map((column) => {
          const items = board.filter((t) => t.column === column.id);
          return (
            <section key={column.id} aria-labelledby={`col-${column.id}`} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 id={`col-${column.id}`} className="text-base font-medium">
                  {column.label}
                </h3>
                <span className="text-sm text-muted-foreground tabular-nums">{items.length}</span>
              </div>
              <p className="text-xs text-muted-foreground">{COLUMN_HELP[column.id]}</p>
              {items.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {items.map((item) => (
                    <BoardCard key={item.id} teamId={team.id} item={item} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      {closed.length > 0 && (
        <Fold summary={`Closed (${closed.length})`}>
          <ul className="grid gap-2 pt-3 md:grid-cols-2 xl:grid-cols-4">
            {closed.map((item) => (
              <BoardCard key={item.id} teamId={team.id} item={item} />
            ))}
          </ul>
        </Fold>
      )}
    </div>
  );
}

async function People({ team }: { team: Team }) {
  const desk = getDesk();
  const worker = (await workerFromSession())!;
  const manages = team.you.role !== "member";
  const [summary, invites, history] = await Promise.all([
    desk.teamMemberSummary(worker, team.id),
    manages ? desk.listTeamInvites(worker, team.id) : Promise.resolve([]),
    manages ? desk.teamInviteHistory(worker, team.id, 20) : Promise.resolve([]),
  ]);
  const byWorker = new Map(summary.map((s) => [s.workerId, s]));
  return (
    <div className="flex flex-col gap-6">
      <BlockHeading
        title="People"
        description={
          manages
            ? "Everyone on the team, whether they can be given work yet, and what each has done and earned here."
            : "Everyone on the team. You see your own work and earnings; the owner and managers see everyone's."
        }
      />
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-card text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-normal">Name</th>
              <th className="px-4 py-3 font-normal">Role</th>
              <th className="px-4 py-3 font-normal">Ready for work</th>
              <th className="px-4 py-3 text-right font-normal">In progress</th>
              <th className="px-4 py-3 text-right font-normal">In review</th>
              <th className="px-4 py-3 text-right font-normal">Done</th>
              <th className="px-4 py-3 text-right font-normal">Earned here</th>
              {manages && <th className="px-4 py-3 font-normal"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {team.members.map((m) => {
              const s = byWorker.get(m.workerId);
              const canRemove = m.workerId !== team.you.workerId && m.role !== "owner" && (team.you.role === "owner" || m.role === "member");
              return (
                <tr key={m.workerId} className="border-t align-top">
                  <td className="px-4 py-3">
                    {m.name}
                    {m.workerId === team.you.workerId && <span className="text-muted-foreground"> (you)</span>}
                    {m.invitedBy && <span className="block text-xs text-muted-foreground">Invited by {m.invitedBy}</span>}
                  </td>
                  <td className="px-4 py-3">{ROLE_LABEL[m.role]}</td>
                  <td className="px-4 py-3">
                    {m.ready ? (
                      "Yes"
                    ) : (
                      <span className="text-muted-foreground">{!m.verified ? "Needs to verify on My account" : "Needs a PayPal email on My account"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{s ? s.tasks.in_progress : ""}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{s ? s.tasks.in_review : ""}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{s ? s.tasks.done : ""}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{s ? money(s.earned + s.paying) : ""}</td>
                  {manages && (
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {team.you.role === "owner" && m.role !== "owner" && (
                          <TeamActionForm
                            action={setRole.bind(null, team.id, m.workerId, m.role === "manager" ? "member" : "manager")}
                            label={m.role === "manager" ? "Make member" : "Make manager"}
                            variant="ghost"
                          />
                        )}
                        {canRemove && (
                          <TeamActionForm
                            action={removeMember.bind(null, team.id, m.workerId)}
                            label="Remove"
                            variant="ghost"
                            confirm={`Remove ${m.name} from ${team.name}? Work they hold stays theirs until you take it back.`}
                          />
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {manages && !team.closed && (
        <Panel className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-lg font-light">Invite people</h3>
            <p className="max-w-[62ch] text-sm text-muted-foreground">
              Send the link to the people you want on the team. They sign in to boreal.work, verify the usual way and choose the name
              the team sees. A link works for {14} days. It&apos;s shown once: we keep only a code that can check it.
            </p>
          </div>
          <TeamActionForm action={createInvite.bind(null, team.id)} label="Make an invite link" variant="default" inline>
            {team.you.role === "owner" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-role">Joins as</Label>
                <Select id="invite-role" name="role" defaultValue="member">
                  <option value="member">Member</option>
                  <option value="manager">Manager</option>
                </Select>
              </div>
            )}
          </TeamActionForm>
          {invites.length > 0 && (
            <ul className="flex flex-col divide-y rounded-xl border text-sm">
              {invites.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
                  <span>
                    {ROLE_LABEL[i.role]} link · made by {i.madeBy} · used {i.uses} of {i.maxUses} · until {when(i.expiresAt)}
                  </span>
                  <TeamActionForm action={revokeInvite.bind(null, team.id, i.id)} label="Withdraw" variant="ghost" />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {history.length > 0 && (
        <Panel className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="text-lg font-light">Who invited whom</h3>
            <p className="max-w-[62ch] text-sm text-muted-foreground">
              Invite links made and withdrawn, by you, a manager or your agent, and who joined with each. Your agent can make member links
              only if you let it, on My account → Agents.
            </p>
          </div>
          <ul className="flex flex-col divide-y rounded-xl border text-sm">
            {history.map((h, n) => (
              <li key={n} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2">
                <span>
                  <span className="font-medium">{h.by}</span> {HISTORY_VERB[h.kind]} {h.detail}
                </span>
                <span className="text-xs text-muted-foreground">{when(h.at)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

const HISTORY_VERB = {
  link_made: "made",
  link_withdrawn: "withdrew",
  joined: "joined",
  hire_invited: "invited",
} as const;

function Projects({ team, current }: { team: Team; current?: string }) {
  const manages = team.you.role !== "member";
  const active = team.projects.filter((p) => !p.archived);
  const archived = team.projects.filter((p) => p.archived);
  return (
    <div className="flex flex-col gap-4">
      <BlockHeading title="Projects" description="Group the team's tasks by site, client or round. Pick one to see only its tasks." />
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/teams/${team.id}`}
          className={cn("rounded-full border px-3 py-1.5 text-sm", !current ? "border-primary bg-primary-soft text-primary-soft-foreground" : "hover:border-primary/50")}
        >
          All tasks
        </Link>
        {active.map((p) => (
          <Link
            key={p.id}
            href={`/teams/${team.id}?project=${p.id}`}
            className={cn("rounded-full border px-3 py-1.5 text-sm", current === p.id ? "border-primary bg-primary-soft text-primary-soft-foreground" : "hover:border-primary/50")}
          >
            {p.name}
          </Link>
        ))}
      </div>
      {manages && !team.closed && (
        <TeamActionForm action={createProject.bind(null, team.id)} label="Add project" inline>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="project-name">New project</Label>
            <Input id="project-name" name="name" required minLength={2} maxLength={80} placeholder="Warehouse audits" className="w-64" />
          </div>
        </TeamActionForm>
      )}
      {manages && current && active.some((p) => p.id === current) && (
        <TeamActionForm action={archiveProject.bind(null, team.id, current, true)} label="Archive this project" variant="ghost" />
      )}
      {archived.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Archived: {archived.map((p) => p.name).join(", ")}
        </p>
      )}
    </div>
  );
}

function PostForm({ team }: { team: Team }) {
  const people = team.members.filter((m) => m.workerId !== team.you.workerId);
  return (
    <Panel className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-light">Post a task to your team</h3>
        <p className="max-w-[62ch] text-sm text-muted-foreground">
          Only your team sees it. Assign it to one person and it goes straight to them once it&apos;s paid for and checked against the
          rulebook; leave it unassigned and anyone on the team can take it. You pay with PayPal on the next page; the money is held until
          the work passes, and your team member is paid the full amount.
        </p>
      </div>
      <TeamActionForm action={postTeamTask.bind(null, team.id)} label="Continue to payment" pendingLabel="Posting…" variant="default" size="default">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t-description">What needs doing</Label>
          <Textarea id="t-description" name="description" required minLength={20} rows={3} placeholder="Check the stock of the three best-selling items at the front shelf and photograph each price tag." />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="t-criteria">How you&apos;ll know it&apos;s done (one check per line)</Label>
          <Textarea id="t-criteria" name="criteria" required rows={3} placeholder={"Each photo shows one item and its price tag\nThe count for each item is in the notes"} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-budget">Pay (USD)</Label>
            <Input id="t-budget" name="budget" inputMode="decimal" required placeholder="8.00" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-hours">Due in (hours)</Label>
            <Input id="t-hours" name="deadlineHours" inputMode="numeric" defaultValue="48" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-format">They send back</Label>
            <Select id="t-format" name="resultFormat" defaultValue="photo">
              <option value="photo">Photos</option>
              <option value="text">A written answer</option>
              <option value="file">A file</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-kind">Where</Label>
            <Select id="t-kind" name="kind" defaultValue="in_person">
              <option value="in_person">On site</option>
              <option value="remote">Remote (text or file)</option>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-assignee">Assign to</Label>
            <Select id="t-assignee" name="assigneeId" defaultValue="">
              <option value="">Anyone on the team</option>
              {people.map((m) => (
                <option key={m.workerId} value={m.workerId}>
                  {m.name}
                  {m.ready ? "" : " (not ready yet)"}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-project">Project</Label>
            <Select id="t-project" name="projectId" defaultValue="">
              <option value="">None</option>
              {team.projects
                .filter((p) => !p.archived)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="t-reviewer">Who judges the result</Label>
            <Select id="t-reviewer" name="reviewer" defaultValue="requester">
              <option value="requester">You</option>
              <option value="boreal">boreal.work</option>
            </Select>
          </div>
        </div>
      </TeamActionForm>
      <p className="text-sm text-muted-foreground">
        Need more hands than your team has? <MoreLink href="/post">Post to boreal.work&apos;s verified people</MoreLink>
      </p>
    </Panel>
  );
}

async function TeamView({ params, searchParams }: Props) {
  const worker = await workerFromSession();
  if (!worker) redirect("/signin");
  const { id } = await params;
  const { project } = await searchParams;
  const desk = getDesk();
  let team: Team;
  try {
    team = await desk.getTeam(worker, id);
  } catch (error) {
    if (error instanceof DeskError && error.code === "not_found") notFound();
    throw error;
  }
  const board = await desk.teamBoard(worker, id, { projectId: project && team.projects.some((p) => p.id === project) ? project : undefined });
  const manages = team.you.role !== "member";
  return (
    <>
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl font-light tracking-[-0.035em] text-balance sm:text-5xl">{team.name}</h1>
        <p className="text-muted-foreground">
          You&apos;re {team.you.role === "owner" ? "the owner" : `a ${team.you.role}`} · {team.members.length} {team.members.length === 1 ? "person" : "people"}
          {team.closed && " · This team is closed"}
        </p>
      </div>
      <Projects team={team} current={project} />
      <section className="flex flex-col gap-4">
        <BlockHeading title="Board" description="Every team task, by where it stands. Open one to comment, see its history, or reassign it." />
        <BoardView team={team} board={board} />
      </section>
      {manages && !team.closed && <PostForm team={team} />}
      <Suspense fallback={<LoadingPanel className="h-48" />}>
        <People team={team} />
      </Suspense>
      {team.you.role !== "owner" && (
        <div className="flex flex-col gap-2 border-t pt-6">
          <p className="text-sm text-muted-foreground">Leaving takes you off the team. Work you hold stays yours to finish or hand back.</p>
          <TeamActionForm action={leaveTeam.bind(null, team.id)} label="Leave the team" variant="ghost" confirm={`Leave ${team.name}?`} />
        </div>
      )}
    </>
  );
}

export default function TeamPage(props: Props) {
  return (
    <main className="flex-1">
      <Container className={`flex flex-col gap-10 ${PAGE_TOP} pb-10 md:pb-14`}>
        <Link href="/me?tab=team" className="group flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" /> Your teams
        </Link>
        <Eyebrow>Your team</Eyebrow>
        <Suspense fallback={<LoadingPanel className="h-96" />}>
          <TeamView {...props} />
        </Suspense>
      </Container>
    </main>
  );
}
