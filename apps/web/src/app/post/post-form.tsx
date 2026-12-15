"use client";

import { POLICY, quoteFees } from "@boreal/core";
import { useActionState, useState } from "react";

import type { ActionState } from "@/app/actions";
import { ButtonLoader } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Fold } from "@/components/page";
import { Textarea } from "@/components/ui/textarea";
import { BRIEF_TEMPLATES } from "@/content/brief-templates";
import { SERVICE_FEE, SERVICE_FEE_SELF_REVIEW } from "@/content/fees";

type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const DEADLINES = [
  { hours: 24, label: "1 day" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "1 week" },
  { hours: 336, label: "2 weeks" },
];

const COUNTRIES = [
  { code: "", label: "Anywhere" },
  { code: "PH", label: "Philippines" },
  { code: "SG", label: "Singapore" },
  { code: "MY", label: "Malaysia" },
  { code: "ID", label: "Indonesia" },
  { code: "TH", label: "Thailand" },
  { code: "VN", label: "Vietnam" },
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "DE", label: "Germany" },
];

const selectClass = "h-9 rounded-lg border border-input bg-background px-2.5 text-sm";

/**
 * A person's task, field for field what post_task takes, with the fee quote worked out as they
 * type. `maxTask` is what they can post per task today (lower until they're verified).
 */
export function PostForm({
  action,
  maxTask,
  verified,
  liftWith,
  attributes,
  addonRails,
  payHow,
  payHeld,
  feeCovers,
  independent = true,
}: {
  action: Action;
  maxTask: number;
  verified: boolean;
  /** What raises the cap here, as a phrase ("verifying your PayPal account with PayPal"). */
  liftWith: string;
  /** Tasks may require proven attributes (the Concordium integration's Concordium ID is on). */
  attributes: boolean;
  /** Integration rails switched on here, besides PayPal. */
  addonRails: string[];
  /** How the person pays next: "with PayPal", "in test CCD from your Concordium Wallet". */
  payHow: string;
  /** Where the money waits until the work passes. */
  payHeld: string;
  /** What the service fee pays for here. Read on the server: the client can't see the add-on settings. */
  feeCovers: string;
  /** Offer "send two independent people". Off when the task is offered to one worker. */
  independent?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [budget, setBudget] = useState("5.00");
  const [reviewer, setReviewer] = useState<"requester" | "boreal">("requester");
  const [criteria, setCriteria] = useState("");
  const [description, setDescription] = useState("");
  const [purpose, setPurpose] = useState("");
  const [kind, setKind] = useState<"in_person" | "remote">("in_person");
  const [resultFormat, setResultFormat] = useState("photo");
  const remote = kind === "remote";

  function chooseKind(next: "in_person" | "remote") {
    setKind(next);
    // A remote result can't be a photo: that's evidence of being somewhere.
    if (next === "remote" && resultFormat === "photo") setResultFormat("text");
  }
  const [template, setTemplate] = useState<string | null>(null);

  function applyTemplate(id: string) {
    const t = BRIEF_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setTemplate(id);
    setDescription(t.description);
    setCriteria(t.criteria.join("\n"));
    setKind(t.kind ?? "in_person");
    setResultFormat(t.resultFormat);
    setBudget(t.pay);
  }

  const cents = Math.round(Number(budget) * 100);
  const quote = Number.isSafeInteger(cents) && cents > 0 ? quoteFees(cents, { reviewer }) : null;
  const checks = criteria.split("\n").filter((l) => l.trim()).length;
  const overCap = cents > maxTask;

  return (
    <form action={formAction} className="flex flex-col gap-8">
      <section className="flex flex-col gap-5 rounded-2xl border bg-card p-6">
        <h2 className="flex items-baseline gap-2.5 text-xl font-light tracking-[-0.015em]">
          <span className="text-sm tabular-nums text-primary">1</span>
          The task
        </h2>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Where it&apos;s done</legend>
          <input type="hidden" name="kind" value={kind} />
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                { value: "in_person", title: "In person", hint: "Someone goes there: a shop, a site, an address." },
                { value: "remote", title: "Remote", hint: "From a screen, anywhere: judge, check online, transcribe, sort." },
              ] as const
            ).map((k) => (
              <button
                key={k.value}
                type="button"
                onClick={() => chooseKind(k.value)}
                aria-pressed={kind === k.value}
                className={`flex flex-col gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors ${kind === k.value ? "border-primary bg-primary-soft text-primary-soft-foreground" : "hover:border-foreground/30"}`}
              >
                <span className="text-sm font-medium">{k.title}</span>
                <span className="text-xs text-muted-foreground">{k.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Start from a template</p>
          <div className="flex flex-wrap gap-2">
            {BRIEF_TEMPLATES.filter((t) => (t.kind ?? "in_person") === kind).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => applyTemplate(t.id)}
                aria-pressed={template === t.id}
                className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${template === t.id ? "border-primary bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:border-foreground/30 hover:text-foreground"}`}
              >
                {t.title}
              </button>
            ))}
          </div>
          {template && (
            <p className="text-xs text-muted-foreground">
              Replace the parts in [brackets] with your own{remote ? ", and put everything the worker needs to look at in the brief." : ", and add the place below."}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="description">What should the worker do?</Label>
          <Textarea
            id="description"
            name="description"
            rows={4}
            required
            minLength={20}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              remote
                ? "Read these two product descriptions (pasted below) and pick the one a first-time buyer would understand faster. Give one reason."
                : "Go to the convenience store at 1234 Main Street and photograph the 500 ml bottled water on the shelf, with its price tag."
            }
          />
          <p className="text-xs text-muted-foreground">
            {remote
              ? "Plain words a stranger can follow, with everything to look at in the brief: pasted text or public links. No sign-ins."
              : "Plain words a stranger can follow: the exact place, item and what the result must show."}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="purpose">
            What is it for? <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="purpose"
            name="purpose"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            minLength={10}
            maxLength={280}
            placeholder={remote ? "So our product page makes sense to first-time buyers." : "So we don't sign a lease on a shop that has closed."}
          />
          <p className="text-xs text-muted-foreground">
            One sentence on who the result helps. Workers see it, and it tells them why their work matters. It is never one of the checks.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="criteria">What counts as done</Label>
          <Textarea
            id="criteria"
            name="criteria"
            rows={4}
            required
            value={criteria}
            onChange={(e) => setCriteria(e.target.value)}
            placeholder={remote ? "The answer names one of the two descriptions\nThe answer gives a reason" : "The photo shows the 500 ml bottles on a shelf\nThe price tag is readable"}
          />
          <p className={`text-xs ${checks > 10 ? "text-destructive" : "text-muted-foreground"}`}>
            One check per line, 1 to 10 ({checks} so far). Each must be something a stranger can verify from the result alone:
            the reviewer judges against these and nothing else.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="resultFormat">What the worker sends back</Label>
          <select id="resultFormat" name="resultFormat" value={resultFormat} onChange={(e) => setResultFormat(e.target.value)} className={selectClass}>
            {!remote && <option value="photo">A photo</option>}
            <option value="text">A written answer</option>
            <option value="file">A file (image or PDF)</option>
          </select>
        </div>

        {!remote && (
        <fieldset className="flex flex-col gap-3 rounded-xl border p-4">
          <legend className="px-1 text-sm font-medium">
            Where <span className="font-normal text-muted-foreground">(recommended for photos)</span>
          </legend>
          <p className="text-xs leading-relaxed text-muted-foreground">
            The worker&apos;s phone reports where each photo is sent from. Anything outside the radius goes to a person before any verdict.
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="placeLabel">Address or landmark</Label>
            <Input id="placeLabel" name="placeLabel" maxLength={160} placeholder="Unit 4, 88 Plaridel St, Mandaue City" />
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
            <div className="flex flex-col gap-2">
              <Label htmlFor="placePoint">Map point</Label>
              <Input id="placePoint" name="placePoint" maxLength={500} placeholder="10.3236, 123.9447 or a Google Maps link" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="placeRadius">Radius (m)</Label>
              <Input id="placeRadius" name="placeRadius" type="number" min={25} max={5000} step={25} defaultValue={150} />
            </div>
          </div>
        </fieldset>
        )}
      </section>

      <Fold
        className="rounded-2xl border bg-card px-6"
        summary={
          <span className="flex items-baseline gap-2.5 text-xl font-light tracking-[-0.015em]">
            <span className="text-sm tabular-nums text-primary">2</span>
            Who can take it
          </span>
        }
        hint="Optional"
      >
        <div className="flex flex-col gap-5 pr-6">
          <p className="text-sm text-muted-foreground">
            {attributes
              ? "Optional. Either one limits the task to workers who proved it with Concordium ID, so it may take longer to fill."
              : "Any verified worker can claim it: verified by PayPal or with Concordium ID, one account per person."}
          </p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Who can do this</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="fulfilment" value="people" defaultChecked /> People only
          </label>
          {/* Agents from NEAR Agent Market will fulfil tasks too; until then the choice is shown, not offered. */}
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="radio" name="fulfilment" value="people_or_agents" disabled /> People or agents (coming soon)
          </label>
        </fieldset>
        {attributes && (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="adult" /> Only workers who are 18 or older
            </label>
            <div className="flex flex-col gap-2">
              <Label htmlFor="country">Worker lives in</Label>
              <select id="country" name="country" defaultValue="" className={selectClass}>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        </div>
      </Fold>

      <section className="flex flex-col gap-5 rounded-2xl border bg-card p-6">
        <h2 className="flex items-baseline gap-2.5 text-xl font-light tracking-[-0.015em]">
          <span className="text-sm tabular-nums text-primary">3</span>
          Pay, deadline and review
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="budget">Worker&apos;s pay (US$)</Label>
            <Input
              id="budget"
              name="budget"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              max={(POLICY.maxTaskBudget / 100).toFixed(2)}
              required
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
            <p className={`text-xs ${overCap ? "text-destructive" : "text-muted-foreground"}`}>
              Up to {usd(maxTask)} a task
              {verified ? "." : ` until you're verified, by ${liftWith} (then up to ${usd(POLICY.maxTaskBudget)}).`} Pay
              fairly for the time it takes.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="deadlineHours">Deadline</Label>
            <select id="deadlineHours" name="deadlineHours" defaultValue="72" className={selectClass}>
              {DEADLINES.map((d) => (
                <option key={d.hours} value={d.hours}>
                  {d.label} from now
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              If nobody takes it by then, you get everything back. A deadline can be at most {POLICY.maxDeadlineMs / 86_400_000} days away (<a href="/rules#R1.8" className="font-mono underline decoration-dotted underline-offset-4">R1.8</a>).
            </p>
          </div>
        </div>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-medium">Who reviews the result</legend>
          <label className="flex gap-3 rounded-xl border p-4 has-checked:border-primary/50 has-checked:bg-primary-soft/30">
            <input
              type="radio"
              name="reviewer"
              value="requester"
              checked={reviewer === "requester"}
              onChange={() => setReviewer("requester")}
              className="mt-1"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">I&apos;ll review it myself</span>
              <span className="text-sm text-muted-foreground">
                A lower fee. You have {POLICY.requesterReviewMs / 3_600_000} hours from the result; then boreal.work decides{" "}
                (<a href="/rules#R5.8" className="font-mono underline decoration-dotted underline-offset-4">R5.8</a>). A fail must cite a rule.
              </span>
            </span>
          </label>
          <label className="flex gap-3 rounded-xl border p-4 has-checked:border-primary/50 has-checked:bg-primary-soft/30">
            <input
              type="radio"
              name="reviewer"
              value="boreal"
              checked={reviewer === "boreal"}
              onChange={() => setReviewer("boreal")}
              className="mt-1"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">boreal.work reviews it</span>
              <span className="text-sm text-muted-foreground">Judged against your checks. You can accept a pass early, or dispute once.</span>
            </span>
          </label>
        </fieldset>

        {independent && (
        <label className="flex gap-3 rounded-xl border p-4 has-checked:border-primary/50 has-checked:bg-primary-soft/30">
          <input type="checkbox" name="independent" className="mt-1" />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">Send two independent people</span>
            <span className="text-sm text-muted-foreground">
              For decisions that matter: a second copy of this task that the first worker can never take. Two people agreeing is stronger evidence
              than one. Each copy is funded and paid on its own.
            </span>
          </span>
        </label>
        )}

        <dl className="grid gap-1.5 rounded-xl bg-muted/60 p-4 text-sm" aria-live="polite">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Worker&apos;s pay</dt>
            <dd className="tabular-nums">{quote ? usd(quote.budget) : "—"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Service fee ({reviewer === "boreal" ? SERVICE_FEE : SERVICE_FEE_SELF_REVIEW})</dt>
            <dd className="tabular-nums">{quote ? usd(quote.serviceFee) : "—"}</dd>
          </div>
          <div className="mt-1 flex justify-between border-t pt-2 font-semibold">
            <dt>Total, held until the work passes</dt>
            <dd className="tabular-nums">{quote ? usd(quote.total) : "—"}</dd>
          </div>
        </dl>
        <div className="border-t">
          <Fold summary="How the payment works">
            <div className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Posting takes you to step 2: you pay {payHow}. {payHeld} Then boreal.work checks the task against its rulebook. If
          the task is refused, fails, expires or you cancel before anyone claims it, your money is released
          {reviewer === "boreal" ? " (a fail still pays the review part of the fee)" : ""}. The service fee covers {feeCovers}; the
          worker receives their pay in full.
        </p>
        {addonRails.length > 0 && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            PayPal tasks reach the most workers, since every worker can be paid there. This site also runs integration rails (
            {addonRails.map((r) => (r === "near" ? "USDC on NEAR" : "tokens on Concordium")).join(", ")}) for agents that pay in
            crypto; workers set up their own wallet to take those tasks.
          </p>
        )}
            </div>
          </Fold>
        </div>
      </section>

      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={pending || overCap || checks > 10} className="w-full sm:w-fit">
        {pending ? (
          <>
            <ButtonLoader />
            Posting…
          </>
        ) : quote ? `Post, then pay ${usd(quote.total)}` : "Post task"}
      </Button>
    </form>
  );
}
