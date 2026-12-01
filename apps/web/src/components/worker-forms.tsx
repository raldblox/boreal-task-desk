"use client";

import { type FormEvent, startTransition, useActionState, useState } from "react";

import type { ActionState } from "@/app/actions";
import { ButtonLoader } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

function FormError({ state }: { state: ActionState }) {
  if (!state?.error) return null;
  return (
    <Alert variant="destructive">
      <AlertDescription>{state.error}</AlertDescription>
    </Alert>
  );
}

/** A single button that runs an action, like claim or release. */
export function ActionButton({
  action,
  children,
  variant = "default",
  size = "lg",
}: {
  action: Action;
  children: React.ReactNode;
  variant?: "default" | "outline";
  size?: "sm" | "lg";
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Button type="submit" variant={variant} disabled={pending} size={size} className="w-full sm:w-fit">
        {pending ? (
          <>
            <ButtonLoader />
            Working…
          </>
        ) : (
          children
        )}
      </Button>
      <FormError state={state} />
    </form>
  );
}

/** Shrinks a photo to at most 2000 px on its longest side as a JPEG, so uploads stay small. */
async function shrinkPhoto(file: File, maxSide = 2000): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  // Some formats (like HEIC on desktop browsers) can't be decoded here; the server validates them.
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
}

/** The phone's location, if the worker allows it: sent with the photos so they can be checked against the task's place. */
function currentFix(): Promise<{ lat: number; lng: number; accuracyM: number; at: string } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy, at: new Date(p.timestamp).toISOString() }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

const MAX_PHOTOS = 4;

/**
 * Hands in a result. For photos: up to four, taken with the camera, sent with the phone's location
 * so boreal.work can check where they were taken. The challenge word goes in at least one photo.
 */
export function SubmitForm({
  action,
  resultFormat,
  challengeWord = null,
  place = null,
}: {
  action: Action;
  resultFormat: "text" | "photo" | "file";
  challengeWord?: string | null;
  place?: { label: string; radiusM: number } | null;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [step, setStep] = useState<"idle" | "locating" | "preparing">("idle");
  const [noFix, setNoFix] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
    if (resultFormat === "photo" && files.length > 0) {
      setStep("locating");
      const fix = await currentFix();
      setNoFix(!fix);
      if (fix) {
        form.set("lat", String(fix.lat));
        form.set("lng", String(fix.lng));
        form.set("accuracy", String(fix.accuracyM));
        form.set("fixAt", fix.at);
      }
      setStep("preparing");
      form.delete("file");
      // Several photos share one 4 MB request, so each is a little smaller.
      for (const file of files.slice(0, MAX_PHOTOS)) form.append("file", await shrinkPhoto(file, files.length > 1 ? 1400 : 2000));
    }
    setStep("idle");
    startTransition(() => formAction(form));
  }

  const busy = pending || step !== "idle";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {resultFormat === "photo" && challengeWord && (
        <div className="flex flex-col gap-1.5 rounded-xl border border-primary/40 bg-primary-soft/30 p-4">
          <p className="text-xs font-medium tracking-wide text-primary uppercase">Your challenge word</p>
          <p className="font-mono text-2xl tracking-tight">{challengeWord}</p>
          <p className="text-sm text-muted-foreground">
            Write it on paper (or show it on your phone&apos;s screen) and keep it in at least one photo. It proves the photo was taken for this
            task, now.
          </p>
        </div>
      )}
      {resultFormat !== "text" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="file">{resultFormat === "photo" ? `Photos (up to ${MAX_PHOTOS})` : "File"}</Label>
          <Input
            id="file"
            name="file"
            type="file"
            required
            multiple={resultFormat === "photo"}
            accept={resultFormat === "photo" ? "image/*" : "image/*,application/pdf"}
            capture={resultFormat === "photo" ? "environment" : undefined}
          />
          {resultFormat === "photo" && (
            <p className="text-xs text-muted-foreground">
              {place
                ? `When you send, your phone shares where you are, once, to check you're within ${place.radiusM} m of ${place.label}. Allow location when asked.`
                : "When you send, your phone shares where you are, once, with the photos. Allow location when asked."}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="text">{resultFormat === "text" ? "Your answer" : "Notes (optional)"}</Label>
        <Textarea id="text" name="text" rows={resultFormat === "text" ? 6 : 3} required={resultFormat === "text"} />
      </div>
      <Button type="submit" disabled={busy} size="lg" className="w-full sm:w-fit">
        {busy && <ButtonLoader />}
        {step === "locating" ? "Checking location" : step === "preparing" ? "Preparing photos" : pending ? "Submitting" : "Submit result"}
      </Button>
      {noFix && place && !pending && (
        <p className="text-xs text-muted-foreground">No location came through, so a person checks where the photos were taken before the verdict.</p>
      )}
      <FormError state={state} />
    </form>
  );
}

export function DisputeForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Label htmlFor="reason">Why is the verdict wrong?</Label>
      <Textarea id="reason" name="reason" rows={4} minLength={10} required />
      <Button type="submit" variant="outline" disabled={pending} size="lg" className="w-full sm:w-fit">
        {pending ? "Sending…" : "Dispute verdict"}
      </Button>
      <FormError state={state} />
    </form>
  );
}

/** Stands in for the Concordium ID wallet until the real proof flow lands. */
export function DevWallet({ action, request, submitLabel = "Prove and sign in" }: { action: Action; request: string; submitLabel?: string }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="request" value={request} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="pseudonym">Pseudonym</Label>
        <Input id="pseudonym" name="pseudonym" required minLength={3} placeholder="ph-maria" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="country">Country of residence</Label>
        <select
          id="country"
          name="country"
          defaultValue="PH"
          className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm"
        >
          <option value="PH">Philippines</option>
          <option value="SG">Singapore</option>
          <option value="US">United States</option>
          <option value="">Don&apos;t share</option>
        </select>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="adult" defaultChecked /> I am 18 or older
      </label>
      <Button type="submit" disabled={pending} size="lg" className="w-full sm:w-fit">
        {pending ? "Verifying…" : submitLabel}
      </Button>
      <FormError state={state} />
    </form>
  );
}
