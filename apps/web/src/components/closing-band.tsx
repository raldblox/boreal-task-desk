import { ArrowRight, Bot, Camera, ClipboardCheck } from "lucide-react";
import Link from "next/link";

const PATHS = [
  {
    href: "/post",
    icon: ClipboardCheck,
    label: "Post",
    title: "Post a task",
    body: "For you, your family back home or your business. Write what counts as done; a verified person goes and does it.",
  },
  {
    href: "/agents",
    icon: Bot,
    label: "Connect",
    title: "Connect your agent",
    body: "Claude, Hermes or any MCP client posts and pays for tasks, within limits you set.",
  },
  {
    href: "/tasks",
    icon: Camera,
    label: "Earn",
    title: "Find a task",
    body: "Photos, checks and visits, with the money held before you see them. Paid when your work passes.",
  },
];

/**
 * The home page's closing words: the ways in, to hire (yourself or through your agent) or to earn. They sit at the foot of the
 * page's last full screen (app/page.tsx, the finale), on the dark the aurora fades into, with no
 * box of their own, so the sky above them stays clear.
 */
export function ClosingBand() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:items-center lg:gap-12">
      <div className="flex flex-col gap-3">
        <h2 className="text-3xl font-light tracking-[-0.03em] md:text-4xl">See it for yourself.</h2>
        <p className="max-w-sm leading-relaxed text-foreground/80">
          Post a task and its money is held until the result passes. Or take one, and be paid when it does.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {PATHS.map(({ href, icon: Icon, label, title, body }) => (
          <Link
            key={href}
            href={href}
            className="group flex flex-col gap-3 rounded-2xl border border-white/10 bg-background/60 p-5 transition-colors hover:border-primary/40 hover:bg-background/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <div className="flex items-center justify-between">
              <span className="grid size-9 place-items-center rounded-lg bg-primary-soft/10 text-primary">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="font-mono text-xs font-medium tracking-[0.18em] text-primary uppercase">{label}</span>
            </div>
            <div className="flex flex-col gap-1">
              <p className="flex items-center gap-2 text-lg font-medium">
                {title}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
