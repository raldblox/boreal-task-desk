import { ArrowRight, Bot, Camera, ClipboardCheck, Gavel, ShieldCheck, Wallet } from "lucide-react";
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

/** What holds on every task, said in a line each: the reasons to try it, under the invitation. */
const PROMISES = [
  { icon: Wallet, text: "The pay is held before anyone starts" },
  { icon: ShieldCheck, text: "Only verified people take tasks" },
  { icon: Gavel, text: "Every verdict cites the rulebook" },
];

/**
 * The home page's last slide (app/page.tsx, the finale), where the aurora comes into its full form.
 * The top of the screen is left to the sky; the invitation sits in the middle, under the aurora,
 * with what is promised on every task; the ways in (to post, through an agent, or to earn) stand
 * along the foot as frosted cards, so the sky still shows through them.
 */
export function ClosingBand() {
  return (
    <div className="flex flex-1 flex-col justify-between gap-12">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 text-center">
        <h2 className="text-4xl font-light tracking-[-0.035em] text-balance sm:text-5xl lg:text-6xl">See it for yourself.</h2>
        <p className="max-w-lg text-lg leading-relaxed text-foreground/85">
          Post a task and its money is held until the result passes. Or take one, and be paid when it does.
        </p>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-foreground/75">
          {PROMISES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2">
              <Icon className="size-4 text-primary" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
        {/* The sky here answers the pointer (components/aurora-sky.tsx); a mouse or trackpad is
            told so. */}
        <p aria-hidden className="mt-1 hidden font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase [@media(pointer:fine)]:block">
          Move across the sky, or click it
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {PATHS.map(({ href, icon: Icon, label, title, body }) => (
          <Link
            key={href}
            href={href}
            className="finale-card group flex flex-col gap-3 rounded-2xl border p-5 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
