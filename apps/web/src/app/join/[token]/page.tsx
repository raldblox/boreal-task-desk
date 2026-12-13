import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { joinTeam } from "@/app/teams/actions";
import { Eyebrow } from "@/components/brand";
import { LoadingPanel } from "@/components/loader";
import { Container, PAGE_TOP, Panel } from "@/components/page";
import { TeamActionForm } from "@/components/team-forms";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

export const metadata: Metadata = { title: "Join a team", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

async function Join({ params }: Props) {
  const { token } = await params;
  const desk = getDesk();
  const [invite, worker] = await Promise.all([desk.previewTeamInvite(token), workerFromSession()]);
  if (!invite || !invite.usable) {
    return (
      <Panel className="flex max-w-xl flex-col gap-3">
        <h1 className="text-3xl font-light tracking-[-0.03em]">This invite link no longer works</h1>
        <p className="text-muted-foreground">It has expired, was used up, or was withdrawn. Ask the person who sent it for a new one.</p>
      </Panel>
    );
  }
  const role = invite.role === "manager" ? "a manager" : "a member";
  return (
    <Panel className="flex max-w-xl flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-light tracking-[-0.03em] text-balance">Join {invite.teamName} on boreal.work</h1>
        <p className="text-muted-foreground">
          You&apos;re invited as {role}. The team posts work for its own people here: you see its tasks, do the ones given to you, and
          you&apos;re paid in full when your result passes review.
        </p>
        <p className="text-sm text-muted-foreground">
          The team sees the name you choose and whether you&apos;re verified, never your sign-in details or documents.
        </p>
      </div>
      {worker ? (
        <TeamActionForm action={joinTeam.bind(null, token)} label="Join the team" pendingLabel="Joining…" variant="default" size="default">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="displayName">Your name on the team</Label>
            <Input id="displayName" name="displayName" required maxLength={60} placeholder="First name and last initial" autoComplete="given-name" />
          </div>
        </TeamActionForm>
      ) : (
        <div className="flex flex-col gap-2">
          <Link href={`/signin?next=${encodeURIComponent(`/join/${token}`)}`} className={buttonVariants({ className: "w-fit" })}>
            Sign in to join
          </Link>
          <p className="text-sm text-muted-foreground">New here? Signing in makes your account. To be given paid work, verify on My account afterwards.</p>
        </div>
      )}
    </Panel>
  );
}

export default function JoinTeamPage(props: Props) {
  return (
    <main className="flex-1">
      <Container className={`flex flex-col gap-8 ${PAGE_TOP} pb-10 md:pb-14`}>
        <Eyebrow>Team invite</Eyebrow>
        <Suspense fallback={<LoadingPanel className="h-64" />}>
          <Join {...props} />
        </Suspense>
      </Container>
    </main>
  );
}
