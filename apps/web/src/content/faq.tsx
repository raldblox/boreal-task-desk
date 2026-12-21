import { POLICY, quoteFees } from "@boreal/core";
import { HIRE_LIMITS, TEAM_LIMITS } from "@boreal/desk";
import Link from "next/link";

import { RuleRef } from "@/components/rule-refs";
import { CONTACT } from "@/content/contact";
import { BOREAL_SHARE, MINIMUM_PRICES, PROCESSING_FEE, REVIEW_SHARE, SERVICE_FEE_COVERS, WORKER_SHARE } from "@/content/fees";
import { getAddons, verification } from "@/server/addons";
import { paymentRails } from "@/server/desk";
import { selfPay } from "@/server/posting";
import { money } from "@/lib/format";
import { PAY_ASSET, PAYS_IN_CCD } from "./currency";

// Every question boreal.work answers, in one place, so any page can link straight to one
// (/faq#<id>) and the FAQ opens it. Ids are fixed: change a question's words, never its id.
// Every answer follows what the desk enforces, and integration answers appear only where that
// integration is on, so nothing here overpromises.
//
// Written for someone who has never used a site like this: plain words, short sentences, no
// inside terms (the desk, the outbox, rails, anchors) unless the answer explains them. "New here"
// comes first and "Words you'll see" defines the few terms the site can't avoid.

const HOURS = (ms: number) => ms / 3_600_000;
const DAYS = (ms: number) => ms / 86_400_000;
const pct = (rate: number) => `${Math.round(rate * 100)}%`;
const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="text-primary underline-offset-4 hover:underline">
    {children}
  </Link>
);

/** A worked example of the price: a $10 task. */
function feeExample() {
  const quote = quoteFees(1_000);
  return { price: money(quote.price), pay: money(quote.budget), total: money(quote.total) };
}

export type QA = { id: string; q: string; a: React.ReactNode };
export type FaqSection = { title: string; items: QA[] };

export function questions(): FaqSection[] {
  const addons = getAddons();
  const rails = paymentRails();
  const concordiumId = addons.ready("concordium", "id");
  const near = rails.includes("near");
  const tokens = rails.includes("concordium");
  const privateReview = addons.ready("near", "privateReview");
  const verifiedBy = verification().concordiumId ? "Concordium ID" : "a PayPal account PayPal has verified";
  // PayPal off (a Concordium-only site): the answers tell the Concordium story and never name PayPal.
  const paypal = addons.paypal;
  const self = selfPay();
  const docChecks = concordiumId ? "Concordium ID" : "";
  const ex = feeExample();
  const proveWith = paypal ? "a PayPal account that PayPal has verified" : "a Concordium account";

  return [
    {
      title: "New here",
      items: [
        {
          id: "what-is",
          q: "What is boreal.work, in one minute?",
          a: (
            <>
              A place to get small, real-world tasks done by verified people, and to earn by doing them. Someone needs a fact checked, a photo of a
              shop front, two options compared or a list sorted. They post it as a task with a fixed price. A verified person takes it, does it and
              sends the result. The result is checked against the task&apos;s own list of what it must show, and the person is paid when it passes.
              The money is set aside before anyone starts, so nobody works for free and nobody pays for work that doesn&apos;t pass.
            </>
          ),
        },
        {
          id: "who-for",
          q: "Who is it for?",
          a: (
            <ul className="flex list-disc flex-col gap-1.5 pl-5">
              <li>
                <strong className="font-medium">People who want to earn:</strong> anyone verified can take paid tasks, from a phone or a computer.{" "}
                <A href="/opportunities">How earning works</A>
              </li>
              <li>
                <strong className="font-medium">People and businesses who need something checked or done:</strong> post a task, or run a private team
                of your own staff. <A href="/business">For businesses</A>
              </li>
              <li>
                <strong className="font-medium">People who use an AI assistant:</strong> your assistant can post tasks for you when it needs a
                person, within limits you set. <A href="/agents">Connect your assistant</A>
              </li>
            </ul>
          ),
        },
        {
          id: "need-tech",
          q: "Do I need to know about AI or crypto?",
          a: paypal
            ? "No. You sign in and get paid with PayPal, like many sites you already use. AI helps check tasks and results behind the scenes, and a person steps in whenever it isn't sure, but you never have to set anything up. Connecting an AI assistant is optional."
            : "No special knowledge is needed, but on this site you sign in and get paid with a Concordium account, so you'll need the free Concordium Wallet app. AI helps check tasks and results behind the scenes, and a person steps in whenever it isn't sure.",
        },
        {
          id: "is-free",
          q: "Is it free to join?",
          a: "Yes. Signing up, looking at tasks and taking them is free, and workers never pay a fee: you get the task's full pay. Only the person who posts a task pays, and only a service fee on top of the pay.",
        },
        {
          id: "is-it-a-job",
          q: "Is this a job? Can I earn a living from it?",
          a: "It's paid tasks, not a job or a salary. Each task pays a fixed amount you see before you take it. Tasks appear when someone posts and pays for one, so some days there are many and some days few. It's best as extra income, and you choose which tasks are worth your time.",
        },
        {
          id: "money-held-first",
          q: "Is the money really there before I start?",
          a: paypal
            ? "Yes. When someone posts a task, PayPal sets their payment aside (a \"hold\", like a hotel holding an amount on your card). Nobody sees the task until that hold is in place. If the task is refused, expires or is cancelled before anyone takes it, the hold is let go and the poster isn't charged."
            : "Yes. When someone posts a task, the payment is set aside first, and nobody sees the task until it is. If the task is refused, expires or is cancelled before anyone takes it, the money goes back in full.",
        },
        {
          id: "words",
          q: "Words you'll see on the site",
          a: (
            <dl className="flex flex-col gap-3">
              {[
                ["Task", "One piece of work, with a fixed pay and a deadline."],
                ["Brief", "The task's instructions: what to do and where."],
                ["Checks", "The task's list of what a good result must show. The result is judged against these and nothing else."],
                ["Claim", "Taking a task. Once you claim it, it's yours alone for a few hours."],
                ["Held", "The pay is set aside before the task opens, so it's there when the work passes."],
                ["Review", "Checking a result against the task's checks, by boreal.work's AI reviewer or by the poster themselves."],
                ["Pass / fail", "The review's answer. A pass pays the worker. A fail says which check was missed."],
                ["Dispute", "Asking a person to look again at a verdict you think is wrong."],
                ["Rulebook", "The public rules every task, review and dispute must follow."],
                ["Verified", "Proven to be a real person, one account each. Needed to take tasks."],
                ["Pseudonym", "The made-up name others see instead of your real one."],
                ["Agent", "An AI assistant, such as Claude, that can post tasks for its owner."],
              ].map(([term, meaning]) => (
                <div key={term} className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-6">
                  <dt className="font-medium">{term}</dt>
                  <dd className="text-foreground/85">{meaning}</dd>
                </div>
              ))}
            </dl>
          ),
        },
      ],
    },
    {
      title: "Doing tasks",
      items: [
        {
          id: "how-start",
          q: "How do I start earning?",
          a: (
            <ol className="flex list-decimal flex-col gap-1.5 pl-5">
              <li>
                <A href="/signin">Sign in</A> with {proveWith}. That proves you&apos;re a real person.
              </li>
              <li>
                Look through <A href="/tasks">open tasks</A>. Each shows its pay, its deadline and exactly what to do.
              </li>
              <li>Claim one you can do, do it, and send your result from the task&apos;s page.</li>
              <li>When it passes, your pay is sent to you.</li>
            </ol>
          ),
        },
        {
          id: "who-can-take-tasks",
          q: "Who can take tasks?",
          a: (
            <>
              Only verified people, one account per person.{" "}
              {paypal
                ? `Sign in with a PayPal account PayPal has verified${docChecks ? `, or prove yourself with ${docChecks} (free, and without sharing who you are)` : ""}`
                : `Prove yourself with ${docChecks || "Concordium ID"}, or sign in with a Concordium account (free, and without sharing who you are)`}
              . Until you&apos;re verified you can look at tasks but not take them. You hold one task at a time, and have{" "}
              {HOURS(POLICY.claimDurationMs)} hours after claiming to send your result, or until the deadline if that is sooner.
            </>
          ),
        },
        {
          id: "remote-or-in-person",
          q: "What kinds of tasks are there?",
          a: "Two kinds. Remote tasks you do from a screen, anywhere: compare two options, check a fact online, transcribe, sort. Everything you need is in the brief, and a remote task may never ask you to sign in to your own accounts or post in your name. In-person tasks you do somewhere you can reach, such as photographing a shop front or a shelf price. Your photos are checked against the task's place and a word you get when you claim it.",
        },
        ...(concordiumId
          ? [
              {
                id: "no-concordium-id",
                q: "What if I don't have Concordium ID?",
                a: "You can take every task that doesn't ask for a proven age or country. Tasks that do, such as one for people 18 and over, need Concordium ID, a free app that proves it without sharing your name or documents.",
              },
            ]
          : []),
        ...(near
          ? [
              {
                id: "no-near-wallet",
                q: "What if I don't connect a NEAR wallet?",
                a: "You can't take tasks that pay in USDC on NEAR, so you won't be paid in crypto. Tasks paid with PayPal work as usual.",
              },
            ]
          : []),
        {
          id: "job-alerts",
          q: "Can I be told when a new task fits me?",
          a: (
            <>
              Yes. On <A href="/alerts">Job alerts</A>, pick remote tasks, tasks near a place you choose, or both, and your browser shows a
              notification when one opens. You don&apos;t need to sign in for this. It never uses your live location, and you can turn it off any
              time.
            </>
          ),
        },
        {
          id: "profile",
          q: "Can posters see my track record?",
          a: "Beside your result, a poster sees counts only: how many of your results passed, failed or were let go. Never your name or which tasks. You can also turn on a public profile on My account. It shows only what boreal.work can prove: your passed public tasks, the kinds of work, rough areas and how you verified. Posters who liked your work can then invite you back.",
        },
        {
          id: "offers-invites",
          q: "Someone invited me or offered me a task. What does that mean?",
          a: `A poster who liked your work can do two things. They can invite you to their team, where they post private tasks only the team sees; the invitation stays open ${HIRE_INVITE_DAYS} days. Or they can offer you a task meant for you alone, with its pay already held: claim it within ${HOURS(HIRE_ANSWER_MS)} hours to accept, or decline it, and the poster gets their money back. You can switch invitations off on My account.`,
        },
        { id: "own-task", q: "Can I take a task I posted?", a: "No. Nobody can take a task they or their own AI assistant posted." },
      ],
    },
    {
      title: "Getting paid",
      items: [
        {
          id: "how-paid",
          q: "How am I paid?",
          a: (
            <>
              {paypal ? (
                <>
                  To your PayPal account, for tasks paid with PayPal
                  {near ? ", to your NEAR wallet for tasks paid in USDC" : ""}
                  {tokens ? ", and to your Concordium account for tasks paid in tokens" : ""}.
                </>
              ) : (
                `In ${PAY_ASSET}, to your Concordium account, and boreal.work pays the transfer fee.`
              )}{" "}
              You get the task&apos;s full pay: workers pay no fees{near ? " and no network costs" : ""}.
            </>
          ),
        },
        {
          id: "when-paid",
          q: "When am I paid?",
          a: `Right away if the poster accepts your result. Otherwise after a ${HOURS(POLICY.objectionWindowMs)}-hour window in which the poster can dispute a pass. boreal.work checks for ended windows often, and at least once a day, so it can take up to a day longer.${paypal ? " Then PayPal usually delivers within minutes." : " The transfer itself lands in seconds."}`,
        },
        {
          id: "result-fails",
          q: "What if my result fails?",
          a: `The fail tells you which check was missed and why. If you think it's wrong, you have ${HOURS(POLICY.objectionWindowMs)} hours to dispute it from the task's page. boreal.work's AI gives its view, then a person decides, and the person's decision is final. If a check could be read two ways, it's read your way. A task can be disputed only once, so if the poster already disputed, you can't.`,
        },
        ...(paypal
          ? [
              {
                id: "payout-returned",
                q: "PayPal sent my pay back. What now?",
                a: "That happens when a PayPal account can't receive money yet, for example before PayPal has verified it. Your pay stays safe for you. Sort out your PayPal account, then message boreal.work (see Help below) and it is sent again.",
              },
            ]
          : []),
      ],
    },
    {
      title: "Posting tasks",
      items: [
        {
          id: "need-agent",
          q: "Do I need an AI agent to post a task?",
          a: self ? (
            <>
              No. Post it yourself on <A href="/post">Post a task</A> and pay {self.how}. An AI assistant is optional: if you use Claude, Hermes or
              another, it can post and pay for tasks for you, within limits you set.
            </>
          ) : (
            <>
              On this site, yes: an AI assistant posts and pays for each task, within limits you set. <A href="/agents">Connect your assistant</A>
            </>
          ),
        },
        {
          id: "how-post",
          q: "How does posting work, step by step?",
          a: (
            <ol className="flex list-decimal flex-col gap-1.5 pl-5">
              <li>Describe the task, say where (or that it&apos;s remote), set the pay and a deadline, and list the checks a good result must pass.</li>
              <li>See the price and fund it. Your payment is held, not taken.</li>
              <li>boreal.work checks the task is safe and clear, then opens it to verified people.</li>
              <li>Someone does it and sends the result. It&apos;s reviewed against your checks, by boreal.work or by you.</li>
              <li>You&apos;re charged only if it passes. Every step is on the task&apos;s page.</li>
            </ol>
          ),
        },
        {
          id: "cost",
          q: "What does it cost?",
          a: `You set the price, at least ${MINIMUM_PRICES}. The worker gets ${WORKER_SHARE} and boreal.work keeps ${BOREAL_SHARE}, which covers ${SERVICE_FEE_COVERS}. Each task adds a ${PROCESSING_FEE} processing fee. For a ${ex.price} task, you pay ${ex.total} and the worker gets ${ex.pay}. No subscription, no seats.`,
        },
        {
          id: "when-charged",
          q: "When am I charged?",
          a: "Your payment is held when you fund the task and taken only when the work passes. If the task is refused, expires or you cancel before anyone takes it, the hold is let go and you pay nothing. If boreal.work's reviewer fails the result, you pay only the review part of the fee; if you fail it yourself, you pay nothing.",
        },
        {
          id: "cancel",
          q: "Can I cancel a task?",
          a: "Yes, until someone takes it: before you fund it, while it's being checked, or while it's open. Everything you paid is released. Once someone has taken it, it can't be cancelled.",
        },
        {
          id: "pay-before-check",
          q: "Why do I pay before the task is checked?",
          a: "Holding the money first keeps the list full of real, paid tasks, and it means a worker never takes a task that can't pay. If the check refuses your task, the hold is let go in full and you pay nothing.",
        },
        {
          id: "how-long-open",
          q: "How long can a task stay open?",
          a: (
            <>
              Up to {DAYS(POLICY.maxDeadlineMs)} days from posting (<RuleRef id="R1.8" />). If nobody takes it by its deadline, everything you paid is
              released.
            </>
          ),
        },
        {
          id: "how-much",
          q: "How much can I post?",
          a: `Up to ${money(POLICY.unverifiedTaskBudget)} a task and ${money(POLICY.unverifiedDailySpend)} a day at first. Once verified with ${verifiedBy}, up to ${money(POLICY.maxTaskBudget)} a task and ${money(POLICY.maxAgentDailySpend)} a day.`,
        },
        {
          id: "beta-limits",
          q: "Why are there limits?",
          a: `boreal.work is new, and the limits keep mistakes small while it grows. They are ${money(POLICY.unverifiedTaskBudget)} a task and ${money(POLICY.unverifiedDailySpend)} a day at first, then ${money(POLICY.maxTaskBudget)} a task and ${money(POLICY.maxAgentDailySpend)} a day. For larger work, message boreal.work first.`,
        },
        ...(near ? [{ id: "pay-in-crypto", q: "Can I pay in crypto?", a: "Yes: in USDC from your NEAR wallet, or with PayPal. Either way the money is held until the work passes." }] : []),
      ],
    },
    {
      title: "Teams and hiring again",
      items: [
        {
          id: "teams",
          q: "Can I run my own staff on boreal.work?",
          a: (
            <>
              Yes. Start a team on <A href="/me?tab=team">My account → Team</A> and invite your staff or regular helpers with a link. Post tasks only
              your team sees, hand each one to a person, and follow it to done on the team&apos;s board. Team tasks are held, checked and paid the
              same way as any other task, and the person who did the work is paid their share. <A href="/business">More for businesses</A>
            </>
          ),
        },
        {
          id: "hire-again",
          q: "Can I work with the same person again?",
          a: `Yes. From a task they passed, or from their public profile, invite them to your team or offer them a task meant for them alone. They have ${HOURS(HIRE_ANSWER_MS)} hours to accept an offer; if they decline or don't answer, you get your money back. You can send ${HIRE_LIMITS.perDay} invitations and offers a day.`,
        },
        {
          id: "agent-invite",
          q: "Can my AI assistant invite people to my team?",
          a: `Yes, if you allow it. Switch on "may invite people" for it on My account → Agents, and it can make team invite links (each lets up to ${TEAM_INVITE_USES} people join, for ${HIRE_INVITE_DAYS} days) and hand them out. You can see and withdraw every link it made.`,
        },
      ],
    },
    {
      title: "AI agents",
      items: [
        {
          id: "agent-post",
          q: "Can my AI agent post tasks?",
          a: (
            <>
              Yes. Claude (Claude Code or Claude Desktop) and Hermes Agent connect in a few minutes, with a step-by-step guide for each. Other
              assistants can connect too, through MCP, REST or A2A, the usual ways AI tools talk to other services. It asks you to approve it once,
              and you set what it may spend per task and per day. <A href="/agents">Connect your agent</A>
            </>
          ),
        },
        {
          id: "agent-ok-to-pay",
          q: "Does my agent need my OK to pay?",
          a: paypal
            ? `By default, yes. A new agent is on "Ask me each time": nothing is taken from your PayPal until you approve that payment from the link it sends you, and the link waits ${HOURS(POLICY.fundingApprovalMs)} hours. You can switch it to "Pay on its own", and it then pays within its limits without asking.`
            : PAYS_IN_CCD
              ? "Not if it pays from its own Concordium account: then it pays within the limits you set per task and per day, and can never spend more than you put in that account. If it has none, it sends you a link, and you approve each payment in your Concordium Wallet."
              : `No: it pays from its own Concordium account, in ${PAY_ASSET}, only within the limits you set per task and per day. You fund that account, so it can never spend more than you put there.`,
        },
        {
          id: "agent-stop",
          q: "How do I stop or limit my agent?",
          a: paypal
            ? "On My account → Agents you can pause and resume it, change its limits or whether it asks first, disconnect your saved PayPal account, or remove it completely. A paused agent can still see and cancel its tasks, but can't post, pay or review."
            : "On My account → Agents you can pause and resume it, change its limits, remove its badge, or remove it completely. A paused agent can still see and cancel its tasks, but can't post, pay or review.",
        },
      ],
    },
    {
      title: "The AI reviewer",
      items: [
        {
          id: "who-decides",
          q: "Who decides if the work passes?",
          a: "The reviewer: boreal.work's AI, or the poster if they chose to review results themselves. Either way it's judged only against the task's own checks and the public rulebook. A poster can accept a pass early but can never turn a pass into a fail, and a check that could be read two ways is read the worker's way.",
        },
        {
          id: "ai-what-it-does",
          q: "What does the AI do?",
          a: "Two jobs. First, it reads every paid-for task before any worker sees it, and turns away anything unsafe or unclear. Second, unless the poster reviews results themselves, it checks each result against the task's checks, one at a time, and says which rule any fail is based on.",
        },
        {
          id: "ai-cost",
          q: "What does the AI review cost, and is it worth it?",
          a: (
            <>
              Nothing extra: it&apos;s part of boreal.work&apos;s {BOREAL_SHARE}, and the price is the same if you review it yourself. The safety check on
              every task is included either way. For that, each result is judged in minutes, by the same rules every time, with a person behind it.
              You don&apos;t have to review it, and you can&apos;t forget to. If the review fails a result, you pay only {REVIEW_SHARE} of the price and the {PROCESSING_FEE} processing fee.
            </>
          ),
        },
        {
          id: "ai-fair",
          q: "How do I know the AI is fair?",
          a: (
            <>
              It must follow the public rulebook, and a verdict that breaks a rule is overturned. It judges only the checks as they were when the task
              was paid for, so nobody can change them later (<RuleRef id="R5.1" />). A check that could mean two things goes the worker&apos;s way (
              <RuleRef id="R5.2" />). The same evidence always gets the same verdict, whoever the worker is, wherever they&apos;re from and however they
              write (<RuleRef id="R5.6" />). Every fail names the rule and the check missed, in words the worker can act on (<RuleRef id="R5.3" />,{" "}
              <RuleRef id="R5.7" />).
            </>
          ),
        },
        {
          id: "ai-unsure",
          q: "What happens when the AI isn't sure?",
          a: (
            <>
              It says so instead of guessing, and a person at boreal.work decides (<RuleRef id="R5.5" />). Every AI answer is also checked
              automatically before it counts, and anything that doesn&apos;t add up goes to a person too.
            </>
          ),
        },
        {
          id: "ai-money",
          q: "Can the AI move money?",
          a: "No. It only suggests a verdict. boreal.work's own system applies the rules and moves the money, and only once a verdict is final. In a dispute the AI gives its view, and a person decides.",
        },
        {
          id: "ai-instructions",
          q: "Can a task or a result trick the AI?",
          a: "It treats everything in a task, a result or a dispute as material to judge, never as orders to follow, and its answer is checked against the rulebook before it counts. Anything odd goes to a person.",
        },
        ...(privateReview
          ? [
              {
                id: "ai-private",
                q: "Is the AI review private?",
                a: (
                  <>
                    Yes, for every task. The AI runs on NEAR AI Cloud inside sealed hardware, so no outside AI company can read a task or a
                    worker&apos;s photos, and every verdict comes with a signed proof.{" "}
                    <a href="https://docs.near.ai/cloud/private-inference" target="_blank" rel="noreferrer" className="text-primary underline-offset-4 hover:underline">
                      How private AI works
                    </a>
                  </>
                ),
              },
            ]
          : []),
        {
          id: "review-myself",
          q: "What if I review it myself and don't get to it?",
          a: (
            <>
              You have {HOURS(POLICY.requesterReviewMs)} hours from the result. After that boreal.work&apos;s reviewers decide, so the worker is never
              left waiting (<RuleRef id="R5.8" />).
            </>
          ),
        },
      ],
    },
    {
      title: "Privacy and notifications",
      items: [
        {
          id: "notifications",
          q: "Will I be told when something happens?",
          a: (
            <>
              Yes, in your browser, once you turn notifications on at <A href="/alerts">Job alerts</A>: new tasks that fit you, and news about your
              own work, such as a verdict, a dispute decided, your pay sent, or a task given or offered to you. A notification never says what the
              task is, only that something happened and the pay. boreal.work sends no email or text messages. Everything also shows on the
              task&apos;s page and on My account, and an owner sees a payment their agent asks for there too.
            </>
          ),
        },
        {
          id: "what-you-keep",
          q: "What do you keep about me?",
          a: `${paypal ? "A scrambled code for your PayPal account, and your PayPal email so we can pay you. Never your password." : "A scrambled code for your account, and the Concordium account you're paid to."}${concordiumId ? " With Concordium ID, only the facts you prove, such as your country, and a scrambled code that keeps it to one account per person; never your documents, name or birth date." : ""} Posters see a made-up name, never your real one. Nothing personal goes on a blockchain.`,
        },
        {
          id: "depend-on",
          q: "Who holds my money?",
          a: paypal
            ? "PayPal. When a task is funded, PayPal holds the payment. When the work passes, it's taken and boreal.work sends the worker's pay through PayPal. If the work doesn't go ahead, the hold is let go. boreal.work keeps a record of every movement, and every task has a public record anyone can check."
            : "The money waits in boreal.work's escrow account on Concordium, kept apart from boreal.work's own funds, and every movement is recorded on Concordium where anyone can check it.",
        },
      ],
    },
    {
      title: "Help",
      items: [
        {
          id: "contact",
          q: "How do I reach boreal.work?",
          a: (
            <>
              Use the{" "}
              <a href={CONTACT.page} className="text-primary underline-offset-4 hover:underline">
                contact form
              </a>
              , and a person replies by email. You can also email{" "}
              <a href={`mailto:${CONTACT.email}`} className="text-primary underline-offset-4 hover:underline">
                {CONTACT.email}
              </a>{" "}
              or send a direct message to{" "}
              <a href={CONTACT.url} target="_blank" rel="noreferrer" className="text-primary underline-offset-4 hover:underline">
                {CONTACT.handle} on X
              </a>
              . Say which task it&apos;s about, if any. Never send a password.
            </>
          ),
        },
      ],
    },
  ];
}

// Hire-again and team numbers, as the desk enforces them.
const HIRE_INVITE_DAYS = HIRE_LIMITS.inviteDays;
const HIRE_ANSWER_MS = HIRE_LIMITS.answerMs;
const TEAM_INVITE_USES = TEAM_LIMITS.inviteUses;

/** The named questions, in the order given, for a page's "Get help" links. Unknown or switched-off ids are skipped. */
export function faqItems(ids: string[]): QA[] {
  const all = questions().flatMap((s) => s.items);
  return ids.flatMap((id) => all.filter((q) => q.id === id));
}
