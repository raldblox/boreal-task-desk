import Link from "next/link";

import { type HireTarget, inviteToTeam } from "@/app/hire/actions";
import { Select, TeamActionForm } from "@/components/team-forms";
import { buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

// Hire again, for a poster: invite this worker into one of your teams, or offer them a task of
// their own. Shown on a passed task you posted and on a public profile.

export function offerHref(target: HireTarget): string {
  return "taskId" in target ? `/hire/offer?task=${target.taskId}` : `/hire/offer?handle=${target.handle}`;
}

export async function HireAgain({ target, signInNext }: { target: HireTarget; signInNext: string }) {
  const worker = await workerFromSession();
  if (!worker || worker.role !== "worker") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">Sign in to invite them into your team or offer them a task.</p>
        <Link href={`/signin?next=${encodeURIComponent(signInNext)}`} className={buttonVariants({ size: "sm" })}>
          Sign in
        </Link>
      </div>
    );
  }
  const options = await getDesk().hireOptions(worker, target);
  if (!options.canHire) return <p className="text-sm text-muted-foreground">You can&apos;t hire them again here: {options.reason}.</p>;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="text-sm">Offer them a task of their own. Only they see it; if they decline or let it lapse, your money is released in full.</p>
        <Link href={offerHref(target)} className={buttonVariants({ size: "sm", className: "w-fit" })}>
          Offer them a task
        </Link>
      </div>
      {options.teams.length > 0 ? (
        <TeamActionForm action={inviteToTeam.bind(null, target)} label="Invite to team" inline>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hire-team">Invite them into your team</Label>
            <Select id="hire-team" name="teamId" defaultValue={options.teams[0]!.id}>
              {options.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
        </TeamActionForm>
      ) : (
        <p className="text-sm text-muted-foreground">
          Run a team? <Link className="underline underline-offset-2" href="/me?tab=team">Start one on My account</Link> to invite them into it.
        </p>
      )}
    </div>
  );
}
