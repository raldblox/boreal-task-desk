import { BlockHeading, LinkTile } from "@/components/page";

export type NextStep = {
  href: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
};

/**
 * The end of a page: where this person goes next. Every page that finishes a step (a guide, a
 * list, an answer) ends with two or three of these, so no page is a dead end.
 */
export function NextSteps({ title = "Where to next", description, steps }: { title?: React.ReactNode; description?: React.ReactNode; steps: (NextStep | false | null | undefined)[] }) {
  const shown = steps.filter((s): s is NextStep => Boolean(s));
  if (shown.length === 0) return null;
  return (
    <section className="flex flex-col gap-5" aria-label={typeof title === "string" ? title : "Where to next"}>
      <BlockHeading title={title} description={description} />
      <div className={shown.length >= 3 ? "grid gap-4 md:grid-cols-3" : "grid gap-4 md:grid-cols-2"}>
        {shown.map((s) => (
          <LinkTile key={s.href} href={s.href} title={s.title} description={s.description} icon={s.icon} />
        ))}
      </div>
    </section>
  );
}
