import type { Metadata } from "next";

import { Container, Cta, PageHero } from "@/components/page";

export const metadata: Metadata = {
  title: "Get your PayPal account verified",
  description: "What \"verified\" means on boreal.work and how to get your PayPal account verified, in any country.",
  alternates: { canonical: "/guide/paypal-verification" },
};

const STEPS = [
  { title: "Log in to PayPal", body: "Use the PayPal account you want to be paid on, at paypal.com or in the PayPal app." },
  { title: "Open your account settings", body: "Look for your profile, account or settings page. PayPal shows what it still needs from you there." },
  {
    title: "Follow PayPal's prompts",
    body: "PayPal may ask you to confirm who you are, or to link a bank account or card and confirm it. The steps differ by country and account, so follow what PayPal shows you rather than a fixed list.",
  },
  { title: "Wait for PayPal to confirm", body: "PayPal tells you when the account is confirmed. It can take a few days." },
];

export default function PayPalVerificationGuide() {
  return (
    <main className="flex-1">
      <PageHero
        kicker="Guide"
        title="Get your PayPal account verified"
        lede="boreal.work only lets verified people claim tasks. Here's what that means and how to get there."
      />
      <Container className="flex max-w-3xl flex-col gap-10 py-10 md:py-14">
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-light tracking-tight">What &quot;verified&quot; means</h2>
          <p className="leading-relaxed text-muted-foreground">
            It means PayPal has confirmed your account, for example by confirming a bank account or card linked to it. PayPal does the checking.
            boreal.work only reads the result when you log in with PayPal, and never sees your card or bank details. It costs nothing to
            claim tasks.
          </p>
        </section>

        <section className="flex flex-col gap-5">
          <h2 className="text-2xl font-light tracking-tight">The steps</h2>
          <ol className="flex flex-col gap-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4 rounded-2xl border bg-card p-5">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-medium text-primary-soft-foreground tabular-nums">
                  {i + 1}
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="font-medium">{step.title}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-light tracking-tight">Then try again</h2>
          <p className="leading-relaxed text-muted-foreground">
            Once PayPal says the account is confirmed, log in with PayPal again so boreal.work can read the new status. Use the same PayPal
            account: it&apos;s also the one that receives your pay.
          </p>
          <div className="pt-2">
            <Cta href="/paypal/login?next=/welcome" external>
              Log in with PayPal again
            </Cta>
          </div>
        </section>
      </Container>
    </main>
  );
}
