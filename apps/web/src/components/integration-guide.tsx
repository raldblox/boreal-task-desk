import Link from "next/link";

import {
  A2aMark,
  ClaudeSpark,
  ClineMark,
  CopilotMark,
  CursorMark,
  GeminiMark,
  GooseMark,
  GrokMark,
  HermesIcon,
  LangChainMark,
  McpMark,
  MetaMark,
  N8nMark,
  OpenAiMark,
  OpenClawMark,
  OpenCodeMark,
  WindsurfMark,
  ZedMark,
} from "@/components/brand-logos";
import type { IntegrationLogo } from "@/content/integrations";
import { cn } from "@/lib/utils";

// Pieces shared by /agents/integrations and /agents/<client>.

/** A client's mark at one size, so every row in a list lines up. `className` sets the size. */
export function IntegrationMark({ logo, className = "size-5" }: { logo: IntegrationLogo; className?: string }) {
  const c = cn("shrink-0", className);
  switch (logo) {
    case "claude":
      return <ClaudeSpark title="" className={c} />;
    case "cursor":
      return <CursorMark title="" className={c} />;
    case "openai":
      return <OpenAiMark title="" className={c} />;
    case "gemini":
      return <GeminiMark title="" className={c} />;
    case "opencode":
      return <OpenCodeMark title="" className={c} />;
    case "goose":
      return <GooseMark title="" className={cn(c, "scale-125")} />;
    case "cline":
      return <ClineMark title="" className={c} />;
    case "windsurf":
      return <WindsurfMark title="" className={c} />;
    case "zed":
      return <ZedMark title="" className={c} />;
    case "copilot":
      return <CopilotMark title="" className={c} />;
    case "grok":
      return <GrokMark title="" className={c} />;
    case "meta":
      return <MetaMark title="" className={c} />;
    case "hermes":
      return <HermesIcon title="" className={cn(c, "rounded-[22%]")} />;
    case "openclaw":
      return <OpenClawMark title="" className={c} />;
    case "n8n":
      return <N8nMark title="" className={c} />;
    case "langchain":
      return <LangChainMark title="" className={c} />;
    case "protocols":
      return (
        <span className="inline-flex shrink-0 items-center gap-1">
          <McpMark title="" className={c} />
          <A2aMark title="" className={c} />
        </span>
      );
  }
}

const codeClass = "rounded bg-primary/8 px-1 py-px font-mono text-[0.85em] text-foreground";
const linkClass = "font-medium text-primary underline underline-offset-2";

/** Plain text with `code` and [links](href), the only markup the integration guides use. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length > 1) {
          return (
            <code key={i} className={codeClass}>
              {part.slice(1, -1)}
            </code>
          );
        }
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const [, label, href] = link;
          if (href.startsWith("/") && !href.endsWith(".md")) {
            return (
              <Link key={i} href={href} className={linkClass}>
                {label}
              </Link>
            );
          }
          return (
            <a key={i} href={href} className={linkClass}>
              {label}
            </a>
          );
        }
        return part;
      })}
    </>
  );
}
