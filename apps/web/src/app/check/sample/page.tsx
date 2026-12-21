import { templateById } from "@boreal/core";
import { Check, MapPin, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";

import { Container, Cta, MoreLink, PAGE_TOP } from "@/components/page";

export const metadata: Metadata = {
  title: "Sample site check report",
  alternates: { canonical: "/check/sample" },
  description: "What a site check report looks like: the verdict, the photos and video, when and where they were taken, and the checks they were judged against. A made-up example.",
};

// A public example of /check/report/[id], laid out the same way, so someone can see what they buy
// before they order. Everything in it is invented and says so; the checks are the real template's.

const TEMPLATE = templateById("site-supplier")!;

const QUESTIONS = ["Is the business name on the building?", "Does it look open and trading?", "Is there a loading bay or warehouse space?"];
const ANSWERS = [
  "Yes. The name board over the gate matches the supplier's name, and the same name is on the reception window.",
  "Yes. Reception was staffed, the gate was open, and two vans were being loaded during the visit.",
  "Yes. A warehouse building with two loading bays sits behind the reception, visible from the gate.",
];

/** A flat drawing standing in for a photo: the brand's illustrations are hand-built SVG. */
function Frame({ scene, caption }: { scene: "front" | "sign" | "street" | "bay"; caption: string }) {
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox="0 0 320 200" className="aspect-[16/10] w-full rounded-xl border bg-card" role="img" aria-label={`Illustration: ${caption}`}>
        <rect width="320" height="200" className="fill-foreground/[0.03]" />
        <rect y="150" width="320" height="50" className="fill-foreground/[0.06]" />
        {scene === "front" && (
          <g>
            <rect x="50" y="60" width="220" height="90" className="fill-foreground/10" />
            <rect x="80" y="44" width="160" height="18" rx="2" className="fill-primary/70" />
            <rect x="96" y="50" width="128" height="6" rx="1" className="fill-background/80" />
            <rect x="70" y="90" width="50" height="60" className="fill-foreground/20" />
            <rect x="140" y="88" width="40" height="28" className="fill-primary/20" />
            <rect x="200" y="90" width="50" height="60" className="fill-foreground/15" />
          </g>
        )}
        {scene === "sign" && (
          <g>
            <rect x="60" y="50" width="200" height="70" rx="4" className="fill-primary/70" />
            <rect x="82" y="70" width="156" height="10" rx="2" className="fill-background/85" />
            <rect x="110" y="90" width="100" height="7" rx="2" className="fill-background/60" />
            <rect x="96" y="120" width="6" height="30" className="fill-foreground/30" />
            <rect x="218" y="120" width="6" height="30" className="fill-foreground/30" />
          </g>
        )}
        {scene === "street" && (
          <g>
            <rect x="150" y="40" width="6" height="110" className="fill-foreground/35" />
            <rect x="96" y="44" width="114" height="22" rx="3" className="fill-primary/60" />
            <rect x="106" y="52" width="94" height="6" rx="1" className="fill-background/85" />
            <rect x="30" y="90" width="80" height="60" className="fill-foreground/10" />
            <rect x="210" y="80" width="90" height="70" className="fill-foreground/10" />
            <rect x="0" y="170" width="320" height="4" className="fill-background/50" />
          </g>
        )}
        {scene === "bay" && (
          <g>
            <rect x="30" y="50" width="260" height="100" className="fill-foreground/10" />
            <rect x="55" y="80" width="80" height="70" className="fill-foreground/20" />
            <rect x="185" y="80" width="80" height="70" className="fill-foreground/20" />
            <rect x="60" y="112" width="70" height="38" rx="3" className="fill-primary/50" />
            <circle cx="76" cy="152" r="7" className="fill-foreground/40" />
            <circle cx="116" cy="152" r="7" className="fill-foreground/40" />
          </g>
        )}
      </svg>
      <figcaption className="text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}

export default function SampleReportPage() {
  return (
    <main className="flex-1">
      <Container className={`${PAGE_TOP} flex max-w-3xl flex-col gap-10 pb-16`}>
        <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">A sample report.</span> Every name, place and picture here is made up, to show what you get. A real
          report has real photos and a real video taken at your address.
        </p>

        <header className="flex flex-col gap-3">
          <p className="font-mono text-xs tracking-[0.18em] text-primary uppercase">Site check report · sample</p>
          <h1 className="text-3xl font-light tracking-[-0.03em] text-balance md:text-4xl">Northgate Supply Co., Unit 4, Harbour Road</h1>
          <p className="text-sm text-muted-foreground">{TEMPLATE.title}. {TEMPLATE.summary}</p>
        </header>

        <section className="flex flex-col gap-2 rounded-2xl border border-primary/30 bg-primary-soft/20 p-5 sm:p-6">
          <p className="flex items-center gap-2 text-lg font-medium">
            <ShieldCheck className="size-5 text-primary" aria-hidden />
            Passed review
          </p>
          <p className="leading-relaxed">
            Every check is met. The video opens on the challenge word and pans to the entrance and the street sign. The name board matches the supplier,
            and the business was open and trading at the time of the visit. All three questions are answered from what was seen.
          </p>
          <p className="text-sm text-muted-foreground">Reviewed by boreal.work against the checks below. The person who went was paid only after this verdict.</p>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-light tracking-tight">Photos and video</h2>
          <div className="relative grid aspect-video w-full place-items-center overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="rounded-md border bg-background px-4 py-2 font-mono text-lg tracking-[0.2em] text-primary">LANTERN 42</span>
              <span className="text-sm text-muted-foreground">15-second video: the challenge word, then the entrance and the street sign</span>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Frame scene="front" caption="Photo 1: the entrance, with the business name over the door" />
            <Frame scene="sign" caption="Photo 2: the name board, readable" />
            <Frame scene="street" caption="Photo 3: the street sign at the corner" />
            <Frame scene="bay" caption="Photo 4: the loading bays, with a van being loaded" />
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-light tracking-tight">Your questions, answered</h2>
          <dl className="flex flex-col divide-y border-y">
            {QUESTIONS.map((q, i) => (
              <div key={q} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-6">
                <dt className="text-sm font-medium">{q}</dt>
                <dd className="text-sm leading-relaxed text-muted-foreground">{ANSWERS[i]}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-light tracking-tight">When and where</h2>
          <ul className="flex flex-col gap-2 text-sm">
            <li>
              Challenge word, issued when the person took the check and shown in the video: <span className="font-mono">LANTERN 42</span>
            </li>
            <li>Photos taken within 6 minutes of each other, 2 hours after the check was taken.</li>
            <li className="flex items-start gap-1.5">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              Taken 22 m from the pin, inside the 75 m radius.
            </li>
            <li className="text-muted-foreground">Each file is stored with its SHA-256 fingerprint and the time our server received it.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-light tracking-tight">The checks it was judged against</h2>
          <ul className="flex flex-col gap-2">
            {[...TEMPLATE.acceptanceCriteria, ...QUESTIONS.map((q) => `Answers the question: ${q}`)].map((c) => (
              <li key={c} className="flex gap-2.5 text-sm leading-relaxed">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                {c}
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-col gap-4 border-t pt-8">
          <p className="text-lg font-light tracking-[-0.015em]">Want one for a real address?</p>
          <div className="flex flex-wrap items-center gap-3">
            <Cta href="/check">Get a place checked</Cta>
            <MoreLink href="/check#nearby">Not sure anyone is near? Ask first</MoreLink>
          </div>
          <p className="text-xs text-muted-foreground">A real report has its own private link, which you can share with anyone you choose.</p>
        </div>
      </Container>
    </main>
  );
}
