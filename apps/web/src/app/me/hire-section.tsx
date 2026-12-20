import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { answerInvite, declineOffer, setProfileSetting } from "@/app/hire/actions";
import { BlockHeading, Panel } from "@/components/page";
import { TeamActionForm } from "@/components/team-forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SITE } from "@/content/agent-guide";
import { money, when } from "@/lib/format";
import { getDesk } from "@/server/desk";
import { When } from "@/components/when";

// My account → Team: tasks offered to you, invitations into teams, your public profile and
// whether posters may invite you back.

/** Offers and invitations waiting for your answer; nothing when there are none. */
export async function HireWaiting({ workerId }: { workerId: string }) {
  const desk = getDesk();
  const me = { role: "worker" as const, workerId };
  const [offers, invites] = await Promise.all([desk.myOffers(me), desk.myHireInvites(me)]);
  if (offers.length === 0 && invites.length === 0) return null;
  return (
    <div className="flex flex-col gap-10">
      {offers.length > 0 && (
        <section className="flex flex-col gap-4">
          <BlockHeading title="Offered to you" description="A poster you worked for offered you a task of your own. Open it to accept, or decline it here: their money goes back to them." />
          <ul className="flex flex-col divide-y rounded-2xl border bg-card">
            {offers.map((task) => (
              <li key={task.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <Link href={`/tasks/${task.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="line-clamp-1 text-sm">{task.description}</p>
                    <p className="text-xs text-muted-foreground">
                      Due <When date={task.deadline} /> ·{" "}
                      {task.status === "open"
                        ? `Accept by ${when(task.offerAnswerBy ?? task.deadline)}`
                        : "Being checked; you'll have 48 hours to accept once it's open"}
                    </p>
                  </div>
                  <span className="text-lg font-light tabular-nums">{money(task.budget)}</span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
                <TeamActionForm action={declineOffer.bind(null, task.id)} label="Decline" variant="ghost" confirm="Decline this task? It closes, and the poster's money goes back to them." />
              </li>
            ))}
          </ul>
        </section>
      )}

      {invites.length > 0 && (
        <section className="flex flex-col gap-4">
          <BlockHeading title="Invitations" description="Posters you worked for asked you onto their team. A team's tasks are private to it, and you're paid the same way." />
          <ul className="flex flex-col gap-3">
            {invites.map((invite) => (
              <li key={invite.id}>
                <Panel className="flex flex-col gap-4 p-5">
                  <div className="flex flex-col gap-1">
                    <p className="font-semibold">{invite.team}</p>
                    <p className="text-xs text-muted-foreground">
                      {invite.fromTask ? `After your task: ${invite.fromTask.description.slice(0, 90)}` : "They found your public profile"} · Open until <When date={invite.expiresAt} />
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <TeamActionForm action={answerInvite.bind(null, invite.id, true)} label="Accept" variant="default" inline>
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor={`name-${invite.id}`}>Your name on the team</Label>
                        <Input id={`name-${invite.id}`} name="displayName" required maxLength={60} className="w-56" />
                      </div>
                    </TeamActionForm>
                    <TeamActionForm action={answerInvite.bind(null, invite.id, false)} label="Decline" variant="ghost" />
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Your public profile, and whether posters may invite you back. */
export async function ProfileSettings({ workerId }: { workerId: string }) {
  const settings = await getDesk().profileSettings(workerId);
  return (
      <section className="flex flex-col gap-4">
        <BlockHeading
          title="Your public profile"
          description="A page that shows only what boreal.work can prove: your passed public tasks, each linked to its record, your pass rate, the kinds of work and areas, and how you verified. No name, no contact details, no team work. Off until you turn it on."
        />
        <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
          {settings.publicProfile && settings.handle ? (
            <p className="text-sm">
              On at{" "}
              <Link className="font-mono underline underline-offset-2" href={`/workers/${settings.handle}`}>
                {SITE.replace(/^https?:\/\//, "")}/workers/{settings.handle}
              </Link>
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Off. Nobody can see a profile of yours.</p>
          )}
          <TeamActionForm
            action={setProfileSetting.bind(null, "publicProfile", !settings.publicProfile)}
            label={settings.publicProfile ? "Turn the profile off" : "Turn the profile on"}
            variant={settings.publicProfile ? "outline" : "default"}
          />
          <div className="flex flex-col gap-2 border-t pt-4">
            <p className="text-sm">
              {settings.hireInvites
                ? "Posters you worked for (and anyone who finds your profile) can invite you onto their team or offer you a task. You always choose."
                : "Invitations are off: nobody can invite you onto a team or offer you a task."}
            </p>
            <TeamActionForm
              action={setProfileSetting.bind(null, "hireInvites", !settings.hireInvites)}
              label={settings.hireInvites ? "Turn invitations off" : "Turn invitations on"}
            />
          </div>
        </div>
      </section>
  );
}
