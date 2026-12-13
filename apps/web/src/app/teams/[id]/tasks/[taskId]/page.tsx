import { BOARD_COLUMNS, DeskError } from "@boreal/desk";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { addComment, assignTask, setTaskProject } from "@/app/teams/actions";
import { Eyebrow } from "@/components/brand";
import { LoadingPanel } from "@/components/loader";
import { BlockHeading, Container, MoreLink, PAGE_TOP, Panel } from "@/components/page";
import { Select, TeamActionForm } from "@/components/team-forms";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { money, when } from "@/lib/format";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

export const metadata: Metadata = { title: "Team task", robots: { index: false, follow: false } };

type Props = { params: Promise<{ id: string; taskId: string }> };

/** What each trail event means, in the team's words. */
const EVENT_LABEL: Record<string, string> = {
  posted: "Posted",
  fund: "Paid for: the money is held",
  screen_ok: "Checked against the rulebook and opened to the team",
  screen_refused: "Refused at the rulebook check; the money was released",
  assignee_set: "Assignee chosen",
  assign: "Assigned",
  assign_skipped: "Couldn't go to the assignee yet, so it's open to the team",
  claim: "Taken",
  release: "Handed back",
  unassign: "Taken back by a manager",
  claim_expired: "Time ran out",
  submit: "Result handed in",
  verdict_pass: "Passed review",
  verdict_fail: "Failed review",
  accept_early: "Pass accepted: paid now",
  dispute: "Verdict disputed",
  window_closed: "Verdict final",
  panel_pass: "Panel decided: pass",
  panel_fail: "Panel decided: fail",
  cancel: "Cancelled; the money was released",
  deadline_passed: "Deadline passed; the money was released",
  flagged_for_human: "Sent to a person at boreal.work",
};

async function TaskView({ params }: Props) {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") redirect("/signin");
  const { id, taskId } = await params;
  const desk = getDesk();
  let detail: Awaited<ReturnType<typeof desk.teamTaskDetail>>;
  let team: Awaited<ReturnType<typeof desk.getTeam>>;
  try {
    [detail, team] = await Promise.all([desk.teamTaskDetail(worker, taskId), desk.getTeam(worker, id)]);
  } catch (error) {
    if (error instanceof DeskError && error.code === "not_found") notFound();
    throw error;
  }
  const { task, comments, activity } = detail;
  if (task.teamId !== team.id) notFound();
  const manages = team.you.role !== "member";
  const mine = await desk.findPersonalRequester(worker.workerId);
  const posted = mine?.id === task.agentId;
  const holding = task.claimedBy === worker.workerId;
  const canReassign = manages && ["awaiting_funding", "posted", "open", "claimed"].includes(task.status);
  const column = BOARD_COLUMNS.find((c) => c.id === task.column)!;
  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{column.label}</Badge>
          {task.project && <Badge variant="outline">{task.project}</Badge>}
        </div>
        <h1 className="max-w-3xl text-3xl font-light tracking-[-0.03em] text-balance sm:text-4xl">{task.description}</h1>
        <p className="text-4xl font-light tracking-[-0.03em] tabular-nums">{money(task.budget)}</p>
        <p className="text-muted-foreground">
          {task.assignee ? `Assigned to ${task.assignee.name}` : "Not assigned: anyone on the team can take it"} · Due {when(task.deadline)}
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {holding && <MoreLink href={`/tasks/${task.id}`}>Do it and hand in the result</MoreLink>}
          {!holding && task.status === "open" && !posted && <MoreLink href={`/tasks/${task.id}`}>Take this task</MoreLink>}
          {posted && <MoreLink href={`/me/posted/${task.id}`}>Pay, review or cancel it</MoreLink>}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Panel className="flex flex-col gap-3">
            <h2 className="text-lg font-light">What counts as done</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {task.acceptanceCriteria.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </Panel>

          <section className="flex flex-col gap-4">
            <BlockHeading as="h2" title="Comments" description="Notes for the team: directions, questions, answers. They don't change the task or its money." />
            {comments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No comments yet.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {comments.map((c) => (
                  <li key={c.id} className="rounded-xl border bg-card p-4">
                    <p className="text-xs text-muted-foreground">
                      {c.author.name}
                      {c.author.kind === "agent" && " (agent)"} · {when(c.at)}
                    </p>
                    <p className="mt-1.5 text-sm whitespace-pre-wrap">{c.body}</p>
                  </li>
                ))}
              </ol>
            )}
            <TeamActionForm action={addComment.bind(null, task.id)} label="Comment" pendingLabel="Sending…">
              <Label htmlFor="comment" className="sr-only">
                Comment
              </Label>
              <Textarea id="comment" name="body" required maxLength={2000} rows={3} placeholder="Write a note for the team" />
            </TeamActionForm>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          {canReassign && (
            <Panel className="flex flex-col gap-4">
              <h2 className="text-lg font-light">Assign</h2>
              <p className="text-sm text-muted-foreground">
                The person gets it as soon as it&apos;s paid for and checked. Someone already on it loses it, and it goes to the new person.
              </p>
              <TeamActionForm action={assignTask.bind(null, task.id)} label="Save" inline>
                <Select name="workerId" defaultValue={task.assigneeId ?? ""} aria-label="Assign to">
                  <option value="">Nobody: open to the team</option>
                  {team.members
                    .filter((m) => m.workerId !== team.you.workerId || !posted)
                    .map((m) => (
                      <option key={m.workerId} value={m.workerId}>
                        {m.name}
                        {m.ready ? "" : " (not ready yet)"}
                      </option>
                    ))}
                </Select>
              </TeamActionForm>
            </Panel>
          )}
          {manages && team.projects.length > 0 && (
            <Panel className="flex flex-col gap-4">
              <h2 className="text-lg font-light">Project</h2>
              <TeamActionForm action={setTaskProject.bind(null, task.id)} label="Save" inline>
                <Select name="projectId" defaultValue={task.projectId ?? ""} aria-label="Project">
                  <option value="">None</option>
                  {team.projects
                    .filter((p) => !p.archived || p.id === task.projectId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </Select>
              </TeamActionForm>
            </Panel>
          )}
          <Panel className="flex flex-col gap-4">
            <h2 className="text-lg font-light">History</h2>
            <p className="text-sm text-muted-foreground">From the task&apos;s audit trail: each step is hashed and chained to the one before.</p>
            <ol className="flex flex-col gap-3 text-sm">
              {activity.map((a) => (
                <li key={a.hash} className="flex flex-col gap-0.5">
                  <span>
                    {EVENT_LABEL[a.type] ?? a.type}
                    {a.member && <span className="text-muted-foreground"> · {a.member}</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{when(a.at)}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </>
  );
}

export default function TeamTaskPage(props: Props) {
  return (
    <main className="flex-1">
      <Container className={`flex flex-col gap-8 ${PAGE_TOP} pb-10 md:pb-14`}>
        <Suspense fallback={null}>
          <BackLink params={props.params} />
        </Suspense>
        <Eyebrow>Team task</Eyebrow>
        <Suspense fallback={<LoadingPanel className="h-96" />}>
          <TaskView {...props} />
        </Suspense>
      </Container>
    </main>
  );
}

async function BackLink({ params }: { params: Props["params"] }) {
  const { id } = await params;
  return (
    <Link href={`/teams/${id}`} className="group flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
      <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" /> Back to the board
    </Link>
  );
}
