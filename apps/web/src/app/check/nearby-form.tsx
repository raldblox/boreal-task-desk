"use client";

import { useActionState } from "react";

import { ButtonLoader } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { askNearby } from "./actions";

/** "Tell me when someone's near": no account needed, just where and how to reach you. */
export function NearbyForm({ action }: { action: typeof askNearby }) {
  const [state, formAction, pending] = useActionState(action, null);
  if (state?.sent) {
    return (
      <p className="rounded-xl border bg-primary-soft/20 p-4 text-sm">
        Thanks. We&apos;ll email you when a verified person is near that address. Nothing is ordered or paid until you choose to.
      </p>
    );
  }
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="nearby-area">Address or area</Label>
        <Input id="nearby-area" name="area" required minLength={3} maxLength={300} className="h-11 text-base" placeholder="Street and number, or the district and city" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="nearby-name">Your name</Label>
          <Input id="nearby-name" name="name" required minLength={2} maxLength={120} className="h-11 text-base" autoComplete="name" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="nearby-email">Email</Label>
          <Input id="nearby-email" name="email" type="email" required maxLength={254} className="h-11 text-base" autoComplete="email" />
        </div>
      </div>
      {/* People never see this field: anything in it came from a bot. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col items-start gap-2">
        <Button type="submit" variant="outline" size="lg" disabled={pending} className="h-11">
          {pending && <ButtonLoader />}
          Notify me
        </Button>
        <p className="text-xs text-muted-foreground">We use your email only to write to you about this address. Answered requests are deleted after a year.</p>
      </div>
    </form>
  );
}
