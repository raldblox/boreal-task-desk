"use client";

import { BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { describeAlerts } from "@/lib/alerts";
import { parsePoint } from "@/lib/place";

// "Get job alerts": browser notifications when a task opens that fits. Nothing is asked of the
// browser until the person clicks, and permission is requested only on "Turn on alerts". Where
// push can't work (an iPhone not yet added to the Home Screen, a browser without it), it says so.

const RADII = [5, 10, 25, 50, 100] as const;

interface Near {
  label: string;
  lat: number;
  lng: number;
  radiusKm: number;
}
interface Alerts {
  remote: boolean;
  near: Near | null;
}

type Support = "checking" | "ok" | "ios-home-screen" | "unsupported" | "blocked";

function detectSupport(): Support {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const push = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (ios && !standalone) return "ios-home-screen";
  if (!push) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return "ok";
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function call(body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch("/api/alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof json.message === "string" ? json.message : "That didn't work. Try again.");
  return json;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export function JobAlerts({ publicKey, signedIn, title = "Get job alerts" }: { publicKey: string; signedIn?: boolean; title?: string }) {
  const [support, setSupport] = useState<Support>("checking");
  const [saved, setSaved] = useState<Alerts | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [remote, setRemote] = useState(true);
  const [nearOn, setNearOn] = useState(false);
  const [label, setLabel] = useState("");
  const [point, setPoint] = useState("");
  const [radius, setRadius] = useState<number>(10);

  useEffect(() => {
    const found = detectSupport();
    setSupport(found);
    if (found !== "ok") return;
    // Only reads what this browser already has; never asks for permission here.
    currentSubscription()
      .then(async (sub) => {
        if (!sub) return;
        const { alerts } = await call({ action: "get", endpoint: sub.endpoint });
        if (alerts) setSaved(alerts as Alerts);
      })
      .catch(() => {});
  }, []);

  function edit() {
    if (saved) {
      setRemote(saved.remote);
      setNearOn(!!saved.near);
      setLabel(saved.near?.label ?? "");
      setPoint(saved.near ? `${saved.near.lat}, ${saved.near.lng}` : "");
      setRadius(saved.near?.radiusKm ?? 10);
    }
    setError(null);
    setNotice(null);
    setOpen(true);
  }

  async function turnOn(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    let near: Near | null = null;
    if (nearOn) {
      const at = parsePoint(point);
      if (label.trim().length < 2) return setError("Name the place, like a town or a neighbourhood.");
      if (!at) return setError("Paste a map link or coordinates for that place, like 14.60, 120.98.");
      near = { label: label.trim(), lat: at.lat, lng: at.lng, radiusKm: radius };
    }
    // Signed in, a browser can take only notifications about the person's own work.
    if (!remote && !near && !signedIn) return setError("Choose remote tasks, a place, or both.");
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setSupport(permission === "denied" ? "blocked" : "ok");
        throw new Error("boreal.work needs your permission to show alerts. Nothing was turned on.");
      }
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const { alerts } = await call({ action: "save", subscription: subscription.toJSON(), choice: { remote, near } });
      setSaved(alerts as Alerts);
      setOpen(false);
      setNotice("Alerts are on. You'll hear about new tasks that fit, at most a few an hour.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setError(null);
    try {
      const sub = await currentSubscription();
      if (sub) {
        await call({ action: "stop", endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setSaved(null);
      setOpen(false);
      setNotice("Alerts are off in this browser.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="job-alerts-title" className="flex flex-col gap-4 rounded-2xl border bg-card p-6">
      <div className="flex items-start gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-soft-foreground">
          <BellRing className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h2 id="job-alerts-title" className="text-lg font-normal tracking-tight">
            {title}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {saved
              ? `On in this browser: ${describeAlerts(saved)}.`
              : "A notification in this browser when a paid task opens that fits you: remote work, or tasks near a place you choose."}
          </p>
        </div>
      </div>

      {support === "ios-home-screen" && (
        <p className="text-sm leading-relaxed">
          On iPhone and iPad, alerts work once boreal.work is on your Home Screen: tap <strong>Share</strong>, then{" "}
          <strong>Add to Home Screen</strong>, open boreal.work from there, and turn alerts on.
        </p>
      )}
      {support === "unsupported" && (
        <p className="text-sm leading-relaxed">
          This browser can&apos;t show notifications from websites, so job alerts won&apos;t work here. Chrome, Edge, Firefox and Safari can.
        </p>
      )}
      {support === "blocked" && (
        <p className="text-sm leading-relaxed">
          Notifications are blocked for boreal.work in this browser. Allow them in the site settings, then come back to turn alerts on.
        </p>
      )}

      {support === "ok" && !open && (
        <div className="flex flex-wrap gap-3">
          <Button onClick={edit} variant={saved ? "outline" : "default"}>
            {saved ? "Change alerts" : title}
          </Button>
          {saved && (
            <Button variant="ghost" onClick={turnOff} disabled={busy}>
              Turn off
            </Button>
          )}
          {saved?.remote && (
            <Link href="/tasks?kind=remote" className="self-center text-sm font-medium text-primary hover:underline">
              See remote tasks
            </Link>
          )}
        </div>
      )}

      {support === "ok" && open && (
        <form onSubmit={turnOn} className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-medium">Tell me about</legend>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} className="size-4 accent-primary" />
              Remote tasks, done from a screen anywhere
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={nearOn} onChange={(e) => setNearOn(e.target.checked)} className="size-4 accent-primary" />
              In-person tasks near a place
            </label>
          </fieldset>
          {nearOn && (
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="alert-place">Place</Label>
                <Input id="alert-place" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="A town or neighbourhood" maxLength={80} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="alert-point">Map link or coordinates</Label>
                <Input id="alert-point" value={point} onChange={(e) => setPoint(e.target.value)} placeholder="Paste a map link" inputMode="url" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="alert-radius">Within</Label>
                <select
                  id="alert-radius"
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))}
                  className="h-10 rounded-lg border bg-background px-3 text-sm"
                >
                  {RADII.map((r) => (
                    <option key={r} value={r}>
                      {r} km
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-3">
                Pick a town or neighbourhood, not your home. boreal.work rounds the point to about a kilometre and never asks for your live location.
              </p>
            </div>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            {signedIn === false
              ? "You're not signed in, so these alerts belong to this browser. Sign in first to see and stop them on My account."
              : "Your browser will ask to allow notifications. Every alert has a link to stop them."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy}>
              {busy ? "Turning on…" : saved ? "Save alerts" : "Turn on alerts"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && !error && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
    </section>
  );
}
