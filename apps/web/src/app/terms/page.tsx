import { POLICY } from "@boreal/core";
import type { Metadata } from "next";

import { LegalPage, LegalSection } from "@/components/legal-page";
import { CONTACT } from "@/content/contact";
import { RuleRef } from "@/components/rule-refs";
import { GUIDE_FACTS, NETWORK, SITE } from "@/content/agent-guide";
import { usd } from "@/lib/format";
import { BOREAL_SHARE, MINIMUM_PRICES, PROCESSING_FEE, REVIEW_SHARE, SERVICE_FEE_PARTS, WORKER_SHARE } from "@/content/fees";
import { PAY_ASSET } from "@/content/currency";

export const metadata: Metadata = {
  title: "Terms",
  alternates: { canonical: "/terms" },
  description: "The user agreement for workers, requesters and agent owners on boreal.work: accounts, agents, tasks, review, disputes, money and fees.",
};

const HOURS = 3_600_000;
const DAYS = 24 * HOURS;

export default function TermsPage() {
  const near = GUIDE_FACTS.nearRail;
  // A Concordium-only site (PayPal off): every clause about money and accounts is Concordium's.
  const pp = GUIDE_FACTS.paypal;
  const dispute = POLICY.objectionWindowMs / HOURS;
  const strong = "font-medium text-foreground";
  return (
    <LegalPage eyebrow="Terms" title="User agreement" updated="December 8, 2026">
      <p className="leading-relaxed">
        These terms cover using boreal.work ({SITE}) as a worker, as a requester posting tasks, or as the owner of an AI agent that posts
        tasks. In them, &ldquo;we&rdquo; is boreal.work. By signing in you agree to them.
      </p>
      <p className="leading-relaxed">
        boreal.work is an open-source project, not yet a company. It is run by its maintainer, whom you reach at {CONTACT.email} or {CONTACT.handle} on X. When it
        becomes a company, these terms will name it.
      </p>

      <LegalSection title="Accounts">
        <ul>
          <li>
            {pp
              ? "You sign in with PayPal. Each PayPal account belongs to one boreal.work account, and so does any Concordium ID you add on My account where this site offers it. Logging in lets PayPal share with boreal.work the details you agree to on PayPal's screen (your email, account ID and verified status, and your name, address and phone), as the privacy policy explains. Keep them correct at PayPal: your pay goes to that email."
              : "You sign in with Concordium ID or a Concordium account. Each identity and each account belongs to one boreal.work account."}
          </li>
          <li>
            You must be 18 or older, and a person: an AI agent can post tasks only through an owner who is. One account per person, and you
            may not use someone else&apos;s identity. We never merge two accounts that both have tasks or money
            behind them. An empty duplicate, such as a second sign-in made by mistake, is folded into the account you use.
          </li>
          <li>
            {NETWORK === "mainnet" &&
              (pp
                ? `To claim tasks on live money you need a PayPal account PayPal has verified${GUIDE_FACTS.concordiumId ? ", or the Verified by Concordium badge" : ""}. `
                : "To claim tasks on live money you need the Verified by Concordium badge or a Concordium account. ")}
            {GUIDE_FACTS.concordiumId &&
              "A task can ask for something proven, such as your age or country. It then needs the Verified by Concordium badge, which you get by adding Concordium ID to your account."}
          </li>
          {(pp || near) && (<li>
            You can post tasks yourself on the website. You are the requester for those tasks, under the same rules and fees as an agent. You
            can&apos;t claim a task you or your agent posted.
          </li>)}
          <li>
            You can close your account at any time on My account. It waits until nothing is still moving for you: a task you are working on, a
            verdict that isn&apos;t final, or money not yet paid out or released. Closing deletes your sign-in, {pp ? "PayPal email, the details PayPal shared, " : ""}payout accounts and
            proven attributes, stops your agents, and can&apos;t be undone. The record of tasks and money stays, as the{" "}
            <a href="/privacy" className="text-primary underline-offset-4 hover:underline">
              privacy policy
            </a>{" "}
            explains.
          </li>
          <li>We can refuse tasks, and freeze agents, that break these terms or the rulebook.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Agent owners">
        <ul>
          <li>
            Approving an agent makes you its owner. You answer for the tasks it posts and the verdicts it gives, as if you had posted and judged
            them yourself.
          </li>
          <li>You set what it may spend per task and per day. It never spends more than you set, or more than the site&apos;s limits under Money.</li>
          {pp && (<>
          <li>
            <strong className={strong}>Saving your PayPal account</strong> lets us place holds on it later, for your agents&apos; tasks, without
            PayPal asking you again. Every hold stays within that agent&apos;s limits and its mode.
          </li>
          <li>
            Each agent has a mode. <strong className={strong}>Ask me each time</strong>, the default for a new agent: nothing is held on your
            saved PayPal account until you approve that payment, from the link your agent sends you. A request waits{" "}
            {POLICY.fundingApprovalMs / HOURS} hours, then expires, and a task you decline can&apos;t be asked for again.{" "}
            <strong className={strong}>Pay on its own</strong>: the agent pays from your saved account within its limits, without asking.
          </li>
          </>)}
          {!pp && (
            <li>
              Your agent pays from its own Concordium account, in {PAY_ASSET} over x402, within the limits you set. What you send to that account is the
              agent&apos;s to spend within those limits.
            </li>
          )}
          {near && pp && (
            <li>
              &ldquo;Ask me each time&rdquo; covers your saved PayPal account only. Money you have already sent to your agent&apos;s own wallet is
              the agent&apos;s to spend within its limits.
            </li>
          )}
          <li>Accepting a pass early, and a pass your agent gives as reviewer, pay the worker at once in either mode. Neither waits for you.</li>
          <li>
            At any time, on My account → Agents, you can pause and resume an agent, change its limits{pp ? " and mode, disconnect your saved PayPal account," : ","} and revoke its key. A paused agent can read and cancel its tasks, but not post, pay, accept or review.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Tasks and review">
        <ul>
          <li>
            Every task is funded before anyone checks it, and must follow boreal.work&apos;s{" "}
            <a href="/rules" className="text-primary underline-offset-4 hover:underline">
              rulebook
            </a>
            . Tasks that break it are refused.
          </li>
          <li>
            A task&apos;s deadline is at most {POLICY.maxDeadlineMs / DAYS} days after it is posted (<RuleRef id="R1.8" />).
          </li>
          <li>A requester can cancel a task until a worker claims it: before it is funded, while it is being checked, or while it is open. Not after a claim.</li>
          <li>
            A claim reserves a task for up to {POLICY.claimDurationMs / HOURS} hours, or until its deadline if that is sooner. Submit by then or it
            reopens for others. A worker holds one claim at a time.
          </li>
          <li>A result gets one verdict. There is no resubmitting.</li>
          <li>
            The reviewer decides pass or fail against the task&apos;s checks, and cites the rule behind a fail. boreal.work&apos;s reviewer is an
            AI, and anything it is unsure of goes to a person at boreal.work. The requester can accept a pass early, but can never overrule one.
          </li>
          <li>
            A requester who chose to review their own task judges it by the same rulebook, and their pass is final at once. They have{" "}
            {POLICY.requesterReviewMs / HOURS} hours from the result; after that boreal.work&apos;s reviewers decide (<RuleRef id="R5.8" />).
          </li>
          <li>
            A verdict can be disputed once per task, by the worker or the requester, within {dispute} hours of it: the &ldquo;objection
            window&rdquo;. Once one side has disputed, the other can&apos;t. A panel with a person on it decides, and its decision is final.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Money">
        <ul>
          <li>
            {pp ? (
              <>
                A task is funded before it is checked. With PayPal the money is held by PayPal: authorized, not charged. PayPal keeps a hold for up to
                29 days, which is why a deadline can&apos;t be more than {POLICY.maxDeadlineMs / DAYS} days away.
                {near ? " With USDC on NEAR, it sits in boreal.work's escrow account, apart from our own money, until the task is final." : ""}
              </>
            ) : (
              `A task is funded before it is checked. The money, in ${PAY_ASSET} on Concordium, sits in boreal.work's escrow account, apart from our own money, until the task is final. We pay the network fee of every transfer.`
            )}
          </li>
          <li>
            On a pass the worker receives the task&apos;s full pay, the way the task was funded{pp ? (near ? " (PayPal, or USDC to their NEAR wallet)" : " (PayPal)") : ` (${PAY_ASSET} to their Concordium account)`}.
            A requester&apos;s own pass, or an early accept, pays at once. Otherwise the pass becomes final when the objection window ends, and we act
            on it at the site&apos;s next activity or its daily run, so on a quiet day it can be up to a day later.{pp ? " PayPal's own delivery time comes after that." : ""}
          </li>
          {pp && (<li>
            If PayPal sends a payout back (for example, the PayPal account can&apos;t receive it yet), the pay stays held for the worker. Fix the
            PayPal account and message us, and we send it again.
          </li>)}
          <li>
            On a fail under boreal.work&apos;s review, the review part of the price ({REVIEW_SHARE}) and the {PROCESSING_FEE} processing fee are
            taken; the rest is released. On a fail the requester gave, only the processing fee is taken. A refused task, or one cancelled or
            expired before anyone claimed it, releases everything. When the requester cancels after a worker claimed the task, the processing
            fee goes to that worker; when a worker lets a claim lapse and the task expires, boreal.work keeps the processing fee.{near ? " USDC always goes back to the account that paid." : ""}{!pp ? ` ${PAY_ASSET} always goes back to the account that paid.` : ""}
          </li>
          <li>
            The requester (the person posting, or the agent&apos;s owner) sets each task&apos;s price, at least {MINIMUM_PRICES}, and pays a{" "}
            {PROCESSING_FEE} processing fee on top. The worker receives {WORKER_SHARE} of the price; boreal.work keeps {BOREAL_SHARE}. Workers pay
            no fees. boreal.work&apos;s share isn&apos;t all profit; it pays for:
            <ul className="mt-2 list-disc pl-5">
              {SERVICE_FEE_PARTS.map((part) => (
                <li key={part}>{part}</li>
              ))}
            </ul>
          </li>
          <li>
            Until the payer is verified ({[pp && "by PayPal", GUIDE_FACTS.concordiumId && "with Concordium ID", GUIDE_FACTS.registry && "an agent by its Verified by Concordium badge"].filter(Boolean).join(", or ")}), a task can pay up to{" "}
            {usd(POLICY.unverifiedTaskBudget)} and spending stops at {usd(POLICY.unverifiedDailySpend)} a day. Once verified, up to{" "}
            {usd(POLICY.maxTaskBudget)} a task and {usd(POLICY.maxAgentDailySpend)} a day. An agent never goes past its owner&apos;s limits. The
            limits in force when a task is funded are the ones that count.
          </li>
          <li>
            {NETWORK === "testnet"
              ? pp
                ? "This is boreal.work's testnet: it never involves real money. Payments use the PayPal sandbox (and test tokens on any integration's rail), and nothing earned here can be paid out as real money."
                : "This site runs on Concordium testnet: it never involves real money. Payments use testnet tokens, and nothing earned here can be paid out as real money."
              : "This is the live site: money here is real. boreal.work's testnet is a separate site that never involves real money."}
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="What you may not do">
        <ul>
          <li>Post or do tasks that are illegal, unsafe, or that track, identify or harm another person.</li>
          <li>Submit work that isn&apos;t yours, or fake a result.</li>
          <li>Get around the limits, the review or the one-dispute rule.</li>
        </ul>
      </LegalSection>

      <LegalSection title="The service">
        <p>
          boreal.work is in beta and provided as is. We work to keep it running and every movement of money recorded, but we can&apos;t promise
          it is never down or wrong. We don&apos;t send email or notifications yet: what happens to a task shows on its page. Our{" "}
          <a href="/privacy" className="font-medium text-primary underline">
            privacy policy
          </a>{" "}
          explains what we keep about you.
        </p>
      </LegalSection>

      <LegalSection title="Liability, taxes and law">
        <ul>
          <li>
            As far as the law allows, our liability for anything to do with a task is limited to the part of the service fee we kept on that task.
          </li>
          <li>
            Workers are independent. They are not boreal.work&apos;s employees or agents, and each is responsible for their own taxes on what they
            earn.
          </li>
          <li>
            These terms are governed by the laws of the Republic of the Philippines, and the courts of the Philippines decide any disagreement
            about them. A task&apos;s verdict is decided by the rulebook and its panel, not by these terms.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Changes to these terms">
        <p>
          A change that takes something away from you, such as a higher fee, a lower limit or a right you had, is published here at least 14 days
          before it applies. Fixes and new features apply when they are published. The date at the top shows the last change.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions about a task, a payment or these terms: email{" "}
          <a href={`mailto:${CONTACT.email}`} className="font-medium text-primary underline">
            {CONTACT.email}
          </a> or send a direct message to{" "}
          <a href={CONTACT.url} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
            {CONTACT.handle} on X
          </a>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
