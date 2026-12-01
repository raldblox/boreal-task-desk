"use client";

import { CheckCircle2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useActionState, useId, useState } from "react";

import { type ContactState, sendContact } from "@/app/contact/actions";
import { ButtonLoader } from "@/components/loader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const TOPICS = [
  { id: "business", label: "Commissioning checks" },
  { id: "agents", label: "Connecting an agent" },
  { id: "work", label: "Working on tasks" },
  { id: "press", label: "Press or partnership" },
  { id: "other", label: "Something else" },
] as const;
type Topic = (typeof TOPICS)[number]["id"];

const isTopic = (value: string | null): value is Topic => TOPICS.some((t) => t.id === value);

/** The contact form. `?topic=business` (or agents, work, press) picks the topic up front. */
export function ContactForm() {
  const params = useSearchParams();
  const asked = params.get("topic");
  const [topic, setTopic] = useState<Topic>(isTopic(asked) ? asked : "business");
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContact, null);
  const id = useId();

  if (state?.sent) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-2xl border bg-card p-6 md:p-8" role="status">
        <CheckCircle2 className="size-6 text-primary" aria-hidden />
        <h2 className="text-2xl font-light tracking-[-0.02em]">Message sent.</h2>
        <p className="leading-relaxed text-muted-foreground">A person at boreal.work reads it and replies to the email you gave.</p>
      </div>
    );
  }

  const field = "flex flex-col gap-2";
  const input = "h-11 rounded-xl px-3.5 md:text-base";
  return (
    <form action={action} className="flex flex-col gap-6 rounded-2xl border bg-card p-6 md:p-8">
      <fieldset className={field}>
        <legend className="mb-2 text-sm font-medium">What is it about?</legend>
        <div className="flex flex-wrap gap-2">
          {TOPICS.map((t) => (
            <label
              key={t.id}
              className={cn(
                "cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                topic === t.id ? "border-primary bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              )}
            >
              <input type="radio" name="topic" value={t.id} aria-label={t.label} checked={topic === t.id} onChange={() => setTopic(t.id)} className="sr-only" />
              {t.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className={field}>
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input id={`${id}-name`} name="name" required minLength={2} maxLength={120} autoComplete="name" className={input} />
        </div>
        <div className={field}>
          <Label htmlFor={`${id}-email`}>Work email</Label>
          <Input id={`${id}-email`} name="email" type="email" required maxLength={254} autoComplete="email" className={input} />
        </div>
      </div>
      <div className={field}>
        <Label htmlFor={`${id}-company`}>
          Company <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input id={`${id}-company`} name="company" maxLength={160} autoComplete="organization" className={input} />
      </div>
      <div className={field}>
        <Label htmlFor={`${id}-message`}>Message</Label>
        <Textarea
          id={`${id}-message`}
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={6}
          className="rounded-xl px-3.5 py-3 md:text-base"
          placeholder={topic === "business" ? "What you need verified, where, and roughly how often." : undefined}
        />
      </div>

      {/* Left empty by people; bots fill it. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <input type="hidden" name="source" value={asked ? `/contact?topic=${asked}` : "/contact"} />

      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
          Used only to reply to you. Never shared, never on a chain. Deleted a year after we close it.
        </p>
        <Button type="submit" size="lg" disabled={pending} className="gap-2">
          {pending && <ButtonLoader />}
          {pending ? "Sending" : "Send message"}
        </Button>
      </div>
    </form>
  );
}
