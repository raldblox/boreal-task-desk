"use client";

import { VIDEO_MAX_SECONDS } from "@boreal/core";
import { type FormEvent, startTransition, useActionState, useEffect, useRef, useState } from "react";

import type { ActionState } from "@/app/actions";
import { ButtonLoader } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { nativeSelectClass } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { addPicks, distanceLabel, distanceM, removePick, withinPlace } from "@/lib/capture";
import { type PhotoMeta, photoMetaOf } from "@/lib/exif";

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

type Fix = { lat: number; lng: number; accuracyM: number; at: string };

/** The phone's location, if the worker allows it: sent with the photos so they can be checked against the task's place. */
function currentFix(maximumAge = 60_000): Promise<Fix | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: p.coords.accuracy, at: new Date(p.timestamp).toISOString() }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge },
    );
  });
}

const MAX_PHOTOS = 4;

type Picked = { file: File; url: string; meta: PhotoMeta };
type Recorded = { blob: Blob; url: string; type: string };

/** A video format this browser can record, smallest first: MP4 where it can (iPhone), else WebM. */
function recordingType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return ["video/mp4", "video/webm;codecs=vp8,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/** Records up to VIDEO_MAX_SECONDS in the page from the back camera, small enough to send with the photos. */
function VideoRecorder({ value, onChange }: { value: Recorded | null; onChange: (v: Recorded | null) => void }) {
  const [phase, setPhase] = useState<"idle" | "recording" | "failed">("idle");
  const [left, setLeft] = useState(VIDEO_MAX_SECONDS);
  const live = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<() => void>(() => {});

  async function start() {
    const type = recordingType();
    if (!type || !navigator.mediaDevices?.getUserMedia) return setPhase("failed");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: true,
      });
    } catch {
      return setPhase("failed");
    }
    if (live.current) {
      live.current.srcObject = stream;
      void live.current.play().catch(() => {});
    }
    // About 450 kbps: 15 seconds is under 1 MB, so it fits beside four photos in one upload.
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 400_000, audioBitsPerSecond: 48_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const ticking: { timer?: ReturnType<typeof setInterval> } = {};
    recorder.onstop = () => {
      clearInterval(ticking.timer);
      stream.getTracks().forEach((t) => t.stop());
      if (live.current) live.current.srcObject = null;
      const blob = new Blob(chunks, { type: type.split(";")[0] });
      onChange(blob.size > 0 ? { blob, url: URL.createObjectURL(blob), type: blob.type } : null);
      setPhase("idle");
    };
    stopRef.current = () => recorder.state === "recording" && recorder.stop();
    setLeft(VIDEO_MAX_SECONDS);
    setPhase("recording");
    recorder.start(1_000);
    const began = Date.now();
    ticking.timer = setInterval(() => {
      const remaining = VIDEO_MAX_SECONDS - Math.floor((Date.now() - began) / 1_000);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) stopRef.current();
    }, 250);
  }

  useEffect(() => () => stopRef.current(), []);

  return (
    <div className="flex flex-col gap-2 rounded-xl border p-4">
      <p className="text-sm font-medium">Short video (required)</p>
      <p className="text-xs text-muted-foreground">
        Up to {VIDEO_MAX_SECONDS} seconds, recorded here at the place: pan slowly across what the checks ask about. No faces or number plates.
      </p>
      <video
        ref={live}
        muted
        playsInline
        className={phase === "recording" ? "aspect-video w-full rounded-lg bg-black object-cover" : "hidden"}
      />
      {value && phase !== "recording" && <video src={value.url} controls playsInline className="aspect-video w-full rounded-lg bg-black" />}
      <div className="flex flex-wrap items-center gap-3">
        {phase === "recording" ? (
          <Button type="button" variant="outline" size="lg" onClick={() => stopRef.current()} className="w-full sm:w-fit">
            Stop ({left} s left)
          </Button>
        ) : (
          <Button type="button" variant="outline" size="lg" onClick={start} className="w-full sm:w-fit">
            {value ? "Record again" : "Record video"}
          </Button>
        )}
      </div>
      {phase === "failed" && (
        <p className="text-xs text-destructive">
          This browser couldn&apos;t open the camera for video. Allow camera and microphone for this site, or try your phone&apos;s main browser.
        </p>
      )}
    </div>
  );
}

/**
 * Hands in a result. For photos: the phone's location is checked first, with how far the worker is
 * from the place; then up to four photos from the camera, shown before sending and removable; and a
 * short video when the task asks for one. Each photo's own time and place are read before it's
 * shrunk (shrinking drops them). Picked photos and the video stay on the page until the result is
 * in, so a failed upload can simply be sent again.
 */
export function SubmitForm({
  action,
  resultFormat,
  challengeWord = null,
  place = null,
  videoRequired = false,
}: {
  action: Action;
  resultFormat: "text" | "photo" | "file";
  challengeWord?: string | null;
  place?: { label: string; radiusM: number; lat?: number; lng?: number } | null;
  videoRequired?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [step, setStep] = useState<"idle" | "locating" | "preparing">("idle");
  const [fix, setFix] = useState<Fix | null>(null);
  const [located, setLocated] = useState<"not_yet" | "busy" | "ok" | "failed">("not_yet");
  const [photos, setPhotos] = useState<Picked[]>([]);
  const [dropped, setDropped] = useState(0);
  const [video, setVideo] = useState<Recorded | null>(null);
  const photo = resultFormat === "photo";

  async function locate() {
    setLocated("busy");
    const got = await currentFix(0);
    setFix(got);
    setLocated(got ? "ok" : "failed");
  }

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = ""; // so the same photo can be picked again after a remove
    const read = await Promise.all(files.map(async (file) => ({ file, url: URL.createObjectURL(file), meta: await photoMetaOf(file) })));
    setPhotos((kept) => {
      const next = addPicks(kept, read, MAX_PHOTOS);
      setDropped(next.dropped);
      return next.kept;
    });
  }

  function remove(index: number) {
    setPhotos((kept) => {
      URL.revokeObjectURL(kept[index]!.url);
      return removePick(kept, index);
    });
    setDropped(0);
  }

  const away = fix && place?.lat !== undefined && place?.lng !== undefined ? distanceM({ lat: place.lat, lng: place.lng! }, fix) : null;
  const inside = away !== null && fix && place ? withinPlace(away, place.radiusM, fix.accuracyM) : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (photo) {
      setStep("locating");
      // A fresh reading at send time, falling back to the one taken before the photos.
      const latest = (await currentFix()) ?? fix;
      if (latest) {
        form.set("lat", String(latest.lat));
        form.set("lng", String(latest.lng));
        form.set("accuracy", String(latest.accuracyM));
        form.set("fixAt", latest.at);
      }
      setStep("preparing");
      form.delete("file");
      // Everything shares one 4 MB request, so photos are smaller when there are several or a video.
      const side = video ? 1200 : photos.length > 1 ? 1400 : 2000;
      for (const p of photos) form.append("file", await shrinkPhoto(p.file, side));
      form.set("photoMeta", JSON.stringify(photos.map((p) => p.meta)));
      if (video) form.append("file", new File([video.blob], video.type === "video/mp4" ? "video.mp4" : "video.webm", { type: video.type }));
    }
    setStep("idle");
    startTransition(() => formAction(form));
  }

  const busy = pending || step !== "idle";
  const missing = photo && (photos.length === 0 || (videoRequired && !video));
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {photo && challengeWord && (
        <div className="flex flex-col gap-1.5 rounded-xl border border-primary/40 bg-primary-soft/30 p-4">
          <p className="text-xs font-medium tracking-wide text-primary uppercase">Your challenge word</p>
          <p className="font-mono text-4xl tracking-tight break-all">{challengeWord}</p>
          <p className="text-sm text-muted-foreground">
            Write it on paper (or show it on your phone&apos;s screen) and keep it in at least one photo. It proves the photo was taken for this
            task, now.
          </p>
        </div>
      )}

      {photo && (
        <div className="flex flex-col gap-2 rounded-xl border p-4">
          <p className="text-sm font-medium">1. Check your location</p>
          <p className="text-xs text-muted-foreground">
            {place ? `So boreal.work can see you're within ${place.radiusM} m of ${place.label}.` : "Sent once, with the photos."} Your phone asks
            first; it&apos;s shared only with this result.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" size="lg" onClick={locate} disabled={located === "busy"} className="w-full sm:w-fit">
              {located === "busy" ? "Checking…" : located === "not_yet" ? "Check my location" : "Check again"}
            </Button>
            {located === "ok" && (
              <span
                aria-live="polite"
                className={`rounded-full px-3 py-1.5 text-sm ${inside === false ? "bg-destructive/10 text-destructive" : "bg-primary-soft text-primary-soft-foreground"}`}
              >
                {away === null
                  ? "Location found"
                  : `You're ${distanceLabel(away)} away${inside === false ? `: get within ${place!.radiusM} m` : inside ? ", close enough" : " (rough reading)"}`}
              </span>
            )}
          </div>
          {located === "failed" && (
            <p className="text-xs text-muted-foreground">
              No location came through. Turn on location for your browser (in your phone&apos;s settings, under location or privacy) and allow it
              for this site, then check again. You can still send, but a person checks where the photos were taken first.
            </p>
          )}
        </div>
      )}

      {photo && (
        <div className="flex flex-col gap-2 rounded-xl border p-4">
          <Label htmlFor="photo-pick" className="text-sm font-medium">
            2. Photos ({photos.length} of {MAX_PHOTOS})
          </Label>
          <Input
            id="photo-pick"
            type="file"
            multiple
            accept="image/*"
            capture="environment"
            onChange={pick}
            disabled={located === "not_yet" || located === "busy" || photos.length >= MAX_PHOTOS}
          />
          {located === "not_yet" && <p className="text-xs text-muted-foreground">Check your location first, then the camera opens.</p>}
          {dropped > 0 && <p className="text-xs text-destructive">Only {MAX_PHOTOS} photos fit; the last {dropped} weren&apos;t added.</p>}
          {photos.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {photos.map((p, i) => (
                <li key={p.url} className="relative overflow-hidden rounded-lg border">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a served image */}
                  <img src={p.url} alt={`Photo ${i + 1} to send`} className="aspect-square w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    className="absolute top-1 right-1 grid size-11 place-items-center rounded-full bg-background/90 text-sm shadow"
                    aria-label={`Remove photo ${i + 1}`}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {photo && videoRequired && <VideoRecorder value={video} onChange={setVideo} />}

      {resultFormat === "file" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="file">File</Label>
          <Input id="file" name="file" type="file" required accept="image/*,application/pdf" />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="text">{resultFormat === "text" ? "Your answer" : "Notes (optional)"}</Label>
        <Textarea id="text" name="text" rows={resultFormat === "text" ? 6 : 3} required={resultFormat === "text"} />
      </div>
      <Button type="submit" disabled={busy || missing} size="lg" className="w-full sm:w-fit">
        {busy && <ButtonLoader />}
        {step === "locating" ? "Checking location" : step === "preparing" ? "Preparing photos" : pending ? "Sending" : "Submit result"}
      </Button>
      {missing && !busy && (
        <p className="text-xs text-muted-foreground">{photos.length === 0 ? "Add at least one photo." : "Record the short video to send."}</p>
      )}
      {state?.error && photo && (
        <p className="text-xs text-muted-foreground">Your photos are still here. Fix what&apos;s above, or tap Submit result again to resend.</p>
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
        <Input id="pseudonym" name="pseudonym" required minLength={3} placeholder="maria-k" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="country">Country of residence</Label>
        <select id="country" name="country" defaultValue="" className={nativeSelectClass}>
          <option value="">Don&apos;t share</option>
          {[
            ["AU", "Australia"], ["BR", "Brazil"], ["CA", "Canada"], ["DE", "Germany"], ["GB", "United Kingdom"], ["IN", "India"],
            ["KE", "Kenya"], ["MX", "Mexico"], ["NG", "Nigeria"], ["PH", "Philippines"], ["SG", "Singapore"], ["US", "United States"],
          ].map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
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
