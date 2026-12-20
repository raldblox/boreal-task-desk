"use client";

import { minimumPrice, quoteFees, TASK_TEMPLATES } from "@boreal/core";
import { useActionState, useState } from "react";

import type { ActionState } from "@/app/actions";
import { ButtonLoader } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

const CHECKS = TASK_TEMPLATES.filter((t) => t.siteCheck);
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const field = "h-11 text-base";

export function CheckForm({ action, maxPrice }: { action: Action; maxPrice: number }) {
  const [state, formAction, pending] = useActionState(action, null);
  const [template, setTemplate] = useState(CHECKS[0]!.id);
  const [price, setPrice] = useState("30");
  const [point, setPoint] = useState("");
  const [locating, setLocating] = useState<string | null>(null);
  const chosen = CHECKS.find((t) => t.id === template)!;

  const cents = Math.round(Number(price) * 100);
  const min = minimumPrice("in_person");
  const valid = Number.isFinite(cents) && cents >= min && cents <= maxPrice;
  const quote = valid ? quoteFees(cents) : null;

  function useMyLocation() {
    if (!navigator.geolocation) return setLocating("This browser can't share a location. Paste the pin instead.");
    setLocating("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPoint(`${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`);
        setLocating("Filled in from where you are now. Only use this if you're at the place.");
      },
      () => setLocating("Couldn't get your location. Paste the pin instead."),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-7">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">What kind of check</legend>
        {CHECKS.map((t) => (
          <label
            key={t.id}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40"
          >
            <input
              type="radio"
              name="template"
              value={t.id}
              checked={template === t.id}
              onChange={() => setTemplate(t.id)}
              className="mt-1 size-4 accent-[var(--primary)]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t.title.replace("Site check: ", "")}</span>
              <span className="text-sm text-muted-foreground">{t.summary}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="address">Address</Label>
        <Input id="address" name="address" required minLength={2} maxLength={160} className={field} placeholder="Street, number, district, as someone would find it" autoComplete="street-address" />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="point">Pin on the map</Label>
        <Input
          id="point"
          name="point"
          required
          maxLength={500}
          value={point}
          onChange={(e) => setPoint(e.target.value)}
          className={field}
          placeholder="10.3236, 123.9447 or a Google Maps link"
        />
        <p className="text-sm text-muted-foreground">
          Open your maps app, press and hold on the spot, and paste the link or the two numbers here. The photos are checked against this pin.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" className="h-11" onClick={useMyLocation}>
            Use my current location
          </Button>
          {locating && <span className="text-sm text-muted-foreground">{locating}</span>}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="radius">How close, in metres</Label>
        <Input id="radius" name="radius" type="number" inputMode="numeric" min={25} max={5000} step={25} defaultValue={75} className={`${field} sm:w-40`} />
        <p className="text-sm text-muted-foreground">75 m suits a single building. Widen it, up to 5,000 m, only if the exact spot is hard to reach.</p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="lookFor">What to look for</Label>
        <Textarea
          id="lookFor"
          name="lookFor"
          maxLength={1500}
          className="min-h-28 text-base"
          placeholder={chosen.brief.replace(/\s*Answer: \[up to 3 questions\]\.?/, "")}
        />
        <p className="text-sm text-muted-foreground">Leave it empty to use a plain description of this check. The checks below always apply.</p>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Questions you want answered (up to 3)</legend>
        {[0, 1, 2].map((i) => (
          <Input key={i} name="question" maxLength={200} className={field} placeholder={i === 0 ? "How many floors does the building have?" : "Optional"} aria-label={`Question ${i + 1}`} />
        ))}
      </fieldset>

      <div className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-sm">
        <p className="font-medium">The check will be judged against</p>
        <ul className="list-disc pl-5 text-muted-foreground">
          {chosen.acceptanceCriteria.map((c) => (
            <li key={c}>{c}</li>
          ))}
          <li>Each of your questions is answered from what was seen</li>
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="price">Your price, in US dollars</Label>
        <Input
          id="price"
          name="price"
          type="number"
          inputMode="decimal"
          min={min / 100}
          max={maxPrice / 100}
          step="0.01"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className={`${field} sm:w-40`}
        />
        <p className="text-sm text-muted-foreground">Most site checks are $25 to $40. A higher price is taken up faster. The lowest is {usd(min)}.</p>
        <p className="text-sm tabular-nums" aria-live="polite">
          {quote ? (
            <>
              Worker gets {usd(quote.budget)} · boreal.work {usd(quote.serviceFee)} · processing fee {usd(quote.processingFee)} ·{" "}
              <span className="font-semibold">You pay {usd(quote.total)}</span>
            </>
          ) : (
            <span className="text-destructive">
              Enter a price from {usd(min)} to {usd(maxPrice)}.
            </span>
          )}
        </p>
      </div>

      <p className="text-sm text-muted-foreground">
        A verified person goes within 72 hours. You pay with PayPal on the next page; it is held, not spent, until the check passes review.
      </p>

      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={pending || !quote} className="h-12 w-full sm:w-fit">
        {pending ? (
          <>
            <ButtonLoader />
            Ordering…
          </>
        ) : quote ? (
          `Order, then pay ${usd(quote.total)}`
        ) : (
          "Order a check"
        )}
      </Button>
    </form>
  );
}
