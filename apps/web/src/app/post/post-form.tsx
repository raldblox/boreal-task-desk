"use client";

import { FEE_POLICY, minimumPrice, POLICY, quoteFees, TASK_TEMPLATES, VIDEO_MAX_SECONDS, VIDEO_SUGGESTED_EXTRA } from "@boreal/core";
import { useActionState, useEffect, useRef, useState } from "react";

import type { ActionState } from "@/app/actions";
import { ButtonLoader } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Fold } from "@/components/page";
import { Textarea } from "@/components/ui/textarea";
import { fillForm, saveDraft, signInHref, takeDraft } from "@/lib/form-draft";
import { parsePoint } from "@/lib/place";
import { BOREAL_SHARE, PROCESSING_FEE, WORKER_SHARE } from "@/content/fees";

type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const DEADLINES = [
  { hours: 24, label: "1 day" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "1 week" },
  { hours: 336, label: "2 weeks" },
];

// Alphabetical, with "Anywhere" first: no country is the default.
const COUNTRIES = [
  { code: "", label: "Anywhere" },
  ...[
    ["AU", "Australia"], ["BR", "Brazil"], ["CA", "Canada"], ["DE", "Germany"], ["FR", "France"], ["GB", "United Kingdom"],
    ["ID", "Indonesia"], ["IN", "India"], ["JP", "Japan"], ["KE", "Kenya"], ["MX", "Mexico"], ["MY", "Malaysia"], ["NG", "Nigeria"],
    ["PH", "Philippines"], ["SG", "Singapore"], ["TH", "Thailand"], ["US", "United States"], ["VN", "Vietnam"], ["ZA", "South Africa"],
  ]
    .map(([code, label]) => ({ code, label }))
    .sort((a, b) => a.label.localeCompare(b.label)),
];

// At least 44 px tall on a phone, the desktop size from sm up.
const selectClass = "h-11 rounded-lg border border-input bg-background px-2.5 text-base sm:h-9 sm:text-sm";

/** The site check default radius, and every other in-person task's. */
const SITE_CHECK_RADIUS = POLICY.siteCheckRadiusM;
const DEFAULT_RADIUS = 150;

/**
 * A person's task in four steps, field for field what post_task takes, with the price split
 * worked out as they type (the same quoteFees the desk charges). `maxTask` is what they can post per task today (lower until they're verified).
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
  signedIn = true,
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
  /** Signed out, the form still works: "Sign in to pay" keeps the draft and comes back to it. */
  signedIn?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [restored, setRestored] = useState(false);
  const [budget, setBudget] = useState("5.00");
  const [reviewer, setReviewer] = useState<"requester" | "boreal">("requester");
  const [criteria, setCriteria] = useState("");
  const [description, setDescription] = useState("");
  const [purpose, setPurpose] = useState("");
  const [kind, setKind] = useState<"in_person" | "remote">("in_person");
  const [resultFormat, setResultFormat] = useState("photo");
  const [video, setVideo] = useState(false);
  const [radius, setRadius] = useState(String(DEFAULT_RADIUS));
  const [point, setPoint] = useState("");
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const remote = kind === "remote";
  const canVideo = !remote && resultFormat === "photo";

  function chooseKind(next: "in_person" | "remote") {
    setKind(next);
    // A remote result can't be a photo: that's evidence of being somewhere.
    if (next === "remote" && resultFormat === "photo") setResultFormat("text");
    if (next === "remote") setVideo(false);
  }
  const [template, setTemplate] = useState<string | null>(null);

  function applyTemplate(id: string) {
    const t = TASK_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setTemplate(id);
    setDescription(t.brief);
    setCriteria(t.acceptanceCriteria.join("\n"));
    setKind(t.kind);
    setResultFormat(t.resultFormat);
    setVideo(t.video === "required");
    setReviewer(t.siteCheck ? "boreal" : reviewer);
    setRadius(String(t.siteCheck ? SITE_CHECK_RADIUS : DEFAULT_RADIUS));
    setBudget((t.suggested.min / 100).toFixed(2));
  }

  /** Fills the map point from this device's location: nothing else is sent anywhere. */
  function useMyLocation() {
    if (!("geolocation" in navigator)) return setLocating("failed");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPoint(`${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`);
        setLocating("idle");
      },
      () => setLocating("failed"),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  // Back from signing in: put the task back as it was left.
  useEffect(() => {
    const draft = takeDraft("post");
    const form = formRef.current;
    if (!draft || !form) return;
    const one = (name: string) => draft[name]?.[0];
    /* eslint-disable react-hooks/set-state-in-effect -- restoring a kept draft once, on arrival */
    if (one("kind") === "remote" || one("kind") === "in_person") setKind(one("kind") as "remote" | "in_person");
    if (one("description") !== undefined) setDescription(one("description")!);
    if (one("purpose") !== undefined) setPurpose(one("purpose")!);
    if (one("criteria") !== undefined) setCriteria(one("criteria")!);
    if (one("resultFormat")) setResultFormat(one("resultFormat")!);
    setVideo(Boolean(one("video")));
    if (one("placeRadius")) setRadius(one("placeRadius")!);
    if (one("placePoint") !== undefined) setPoint(one("placePoint")!);
    if (one("budget")) setBudget(one("budget")!);
    if (one("reviewer") === "boreal" || one("reviewer") === "requester") setReviewer(one("reviewer") as "boreal" | "requester");
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // The fields the form doesn't hold in state, once they've rendered.
    requestAnimationFrame(() => fillForm(form, draft, ["kind", "description", "purpose", "criteria", "resultFormat", "video", "placeRadius", "placePoint", "budget", "reviewer"]));
  }, []);

  function keepAndSignIn(e: React.FormEvent<HTMLFormElement>) {
    if (signedIn) return;
    e.preventDefault();
    saveDraft("post", e.currentTarget);
    window.location.assign(signInHref("/post"));
  }

  const cents = Math.round(Number(budget) * 100);
  const quote = Number.isSafeInteger(cents) && cents > 0 ? quoteFees(cents, { reviewer }) : null;
  const checks = criteria.split("\n").filter((l) => l.trim()).length;
  const overCap = cents > maxTask;
  const floor = minimumPrice(kind);
  const underFloor = Number.isSafeInteger(cents) && cents > 0 && cents < floor;
  const pinned = parsePoint(point);

  return (
    <form ref={formRef} action={formAction} onSubmit={keepAndSignIn} className="flex flex-col gap-8">
      {restored && (
        <Alert>
          <AlertDescription>Your task is filled in as you left it. Look it over, then post.</AlertDescription>
        </Alert>
      )}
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
                <span className={`text-xs ${kind === k.value ? "opacity-80" : "text-muted-foreground"}`}>{k.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Start from a template</p>
          <div className="flex flex-wrap gap-2">
            {TASK_TEMPLATES.filter((t) => t.kind === kind).map((t) => (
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

        {canVideo && (
          <label className="flex gap-3 rounded-xl border p-4 has-checked:border-primary/50 has-checked:bg-primary-soft/30">
            <input type="checkbox" name="video" checked={video} onChange={(e) => setVideo(e.target.checked)} className="mt-1 size-5 sm:size-4" />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">Ask for a short video too</span>
              <span className="text-sm text-muted-foreground">
                Up to {VIDEO_MAX_SECONDS} seconds, recorded in the page at the place, with the photos. Suggested: add {usd(VIDEO_SUGGESTED_EXTRA)} to
                the price. A result with a video is always checked by a person.
              </span>
            </span>
          </label>
        )}
      </section>

      {!remote && (
        <section className="flex flex-col gap-4 rounded-2xl border bg-card p-6">
          <h2 className="flex items-baseline gap-2.5 text-xl font-light tracking-[-0.015em]">
            <span className="text-sm tabular-nums text-primary">2</span>
            Where <span className="text-sm font-normal text-muted-foreground">(recommended for photos)</span>
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            The worker&apos;s phone reports where each photo is taken. Anything outside the radius goes to a person before any verdict.
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="placeLabel">Address or landmark</Label>
            <Input id="placeLabel" name="placeLabel" maxLength={160} placeholder="Building, street and number, area" autoComplete="street-address" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="placePoint">Map pin</Label>
            <Input
              id="placePoint"
              name="placePoint"
              maxLength={500}
              value={point}
              onChange={(e) => setPoint(e.target.value)}
              placeholder="Latitude, longitude, or a Google Maps or OpenStreetMap link"
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <Button type="button" variant="outline" size="sm" onClick={useMyLocation} disabled={locating === "busy"} className="h-11 sm:h-8">
                {locating === "busy" ? "Finding you…" : "Use where I am now"}
              </Button>
              {pinned ? (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${pinned.lat}&mlon=${pinned.lng}#map=18/${pinned.lat}/${pinned.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  Check the pin on a map
                </a>
              ) : (
                point.trim() && <span className="text-destructive">That isn&apos;t a point or a map link we can read.</span>
              )}
            </div>
            {locating === "failed" && (
              <p className="text-xs text-muted-foreground">Couldn&apos;t read your location. Paste a map link to the place instead.</p>
            )}
            <p className="text-xs text-muted-foreground">
              Find the place in any map app, drop a pin and paste its link here. Nothing you type is sent to a map service.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:max-w-56">
            <Label htmlFor="placeRadius">Radius (m)</Label>
            <Input id="placeRadius" name="placeRadius" type="number" min={25} max={5000} step={25} value={radius} onChange={(e) => setRadius(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              Site checks use {SITE_CHECK_RADIUS} m; widen it for a big site (25 to 5,000 m).
            </p>
          </div>
        </section>
      )}

      <Fold
        className="rounded-2xl border bg-card px-6"
        summary={
          <span className="flex items-baseline gap-2.5 text-xl font-light tracking-[-0.015em]">
            <span className="text-sm tabular-nums text-primary">{remote ? 2 : 3}</span>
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
          <span className="text-sm tabular-nums text-primary">{remote ? 3 : 4}</span>
          Price, deadline and review
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="budget">Your price (US$)</Label>
            <Input
              id="budget"
              name="budget"
              type="number"
              inputMode="decimal"
              min={(floor / 100).toFixed(2)}
              step="0.01"
              max={(POLICY.maxTaskBudget / 100).toFixed(2)}
              required
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
            />
            <p className={`text-xs ${overCap || underFloor ? "text-destructive" : "text-muted-foreground"}`}>
              {underFloor ? `At least ${usd(floor)} for ${remote ? "a remote" : "an in-person"} task. ` : `From ${usd(floor)}, up to ${usd(maxTask)} a task`}
              {underFloor ? "" : verified ? "." : ` until you're verified, by ${liftWith} (then up to ${usd(POLICY.maxTaskBudget)}).`} The worker gets{" "}
              {WORKER_SHARE} of it, so price it fairly for the time it takes.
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
                Same price. You have {POLICY.requesterReviewMs / 3_600_000} hours from the result; then boreal.work decides{" "}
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
            <dt className="text-muted-foreground">Price</dt>
            <dd className="tabular-nums">{quote ? usd(quote.price) : "—"}</dd>
          </div>
          <div className="flex justify-between pl-3">
            <dt className="text-muted-foreground">To the person who does it ({WORKER_SHARE})</dt>
            <dd className="tabular-nums">{quote ? usd(quote.budget) : "—"}</dd>
          </div>
          <div className="flex justify-between pl-3">
            <dt className="text-muted-foreground">boreal.work ({BOREAL_SHARE})</dt>
            <dd className="tabular-nums">{quote ? usd(quote.serviceFee) : "—"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Processing fee</dt>
            <dd className="tabular-nums">{quote ? usd(quote.processingFee) : PROCESSING_FEE}</dd>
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
          the task is refused, expires unclaimed or you cancel before anyone claims it, everything is released. On a fail you get the price
          back{reviewer === "boreal" ? ` less the review part (${FEE_POLICY.reviewSharePct}%)` : ""}; the {PROCESSING_FEE} processing fee is kept. If you cancel
          after someone claimed it, the processing fee goes to that worker for their trouble. boreal.work&apos;s share covers {feeCovers}.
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
      <Button type="submit" size="lg" disabled={pending || overCap || underFloor || checks > 10} className="w-full sm:w-fit">
        {pending ? (
          <>
            <ButtonLoader />
            Posting…
          </>
        ) : quote ? (signedIn ? `Post, then pay ${usd(quote.total)}` : `Sign in to pay ${usd(quote.total)}`) : signedIn ? "Post task" : "Sign in to post"}
      </Button>
      {!signedIn && (
        <p className="-mt-4 text-sm text-muted-foreground">
          Next you sign in and come straight back here, with everything you typed kept. Nothing is paid until you confirm.
        </p>
      )}
    </form>
  );
}
