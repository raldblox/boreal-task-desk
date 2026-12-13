import { NearLogo } from "@/components/chain-logos";
import { cn } from "@/lib/utils";

// Other companies' logos, from their own published files, never redrawn (brand.md, "Other
// companies' marks"). Sources:
// - Claude: the wordmark on claude.com (spark in Claude's orange, the word in the text colour).
// - NEAR AI: near.ai/branding/logos/primary (the "AI" in NEAR AI's blue). Not the NEAR token's
//   mark, which stays in chain-logos.tsx for NEAR wallets and USDC on NEAR.
// - Hermes Agent: the app icon from NousResearch/hermes-agent (assets/icon-master.svg, MIT).
// - MCP: the logo on modelcontextprotocol.io. A2A: a2a-protocol.org's logo. x402: x402.org's.
// - Concordium: the wordmark on concordium.com (the mark alone is ConcordiumLogo in chain-logos).
// One-colour logos are drawn as a mask over the text colour, so they follow light and dark; the
// files live in public/brands/. Every logo carries its name as its accessible label.

type LogoProps = { className?: string; title?: string };

export function ClaudeLogo({ className, title = "Claude" }: LogoProps) {
  return (
    <svg viewBox="0 0 573 125" fill="currentColor" role="img" aria-label={title} className={cn("h-5 w-auto", className)}>
      <path fill="#D97757" d="m54.38 118.75 1.74-7.75 2-10 1.63-8 1.5-9.87.88-3.25-.13-.25-.62.12L53.88 90 42.5 105.38l-9 9.5-2.12.87-3.75-1.87.37-3.5 2.13-3L42.5 91.5l7.5-9.87L54.88 76l-.13-.75h-.25l-33 21.5-5.87.75L13 95.13l.38-3.88L14.62 90l9.88-6.87 24.63-13.75.37-1.25-.37-.63h-1.26l-4.12-.25-14-.37-12.12-.5-11.88-.63-3-.62L0 61.38l.25-1.88 2.5-1.62 3.63.24 7.87.63 11.88.75 8.62.5 12.75 1.38h2l.25-.88-.62-.5-.5-.5-12.38-8.25L23 42.5l-7-5.12-3.75-2.63-1.87-2.37-.76-5.26L13 23.38l4.63.38 1.12.25 4.63 3.63 9.87 7.62 13 9.63 1.88 1.5.87-.5v-.38l-.87-1.37-7-12.76-7.5-13L30.25 13l-.87-3.25q-.5-1.68-.5-3.75L32.74.75 34.88 0l5.24.75 2.13 1.88L45.5 10l5.13 11.63 8.12 15.75 2.38 4.74 1.24 4.26.5 1.37h.88V47l.63-9 1.25-10.87 1.25-14 .37-4 2-4.76 3.88-2.5 3 1.38 2.5 3.63-.38 2.25-1.37 9.62-3 15.13L72 44.12h1.13l1.25-1.37L79.5 36l8.63-10.75L91.88 21l4.5-4.75L99.25 14h5.38l3.87 5.88-1.75 6.12-5.5 7-4.62 5.88L90 47.75l-4 7.13.38.5h.87l14.88-3.26 8.12-1.37 9.5-1.62 4.38 2 .5 2-1.75 4.24-10.25 2.5-12 2.38-17.88 4.25-.25.13.25.37 8 .75 3.5.25h8.5l15.75 1.13 4.13 2.75 2.37 3.25-.37 2.62-6.38 3.13-8.5-2-20-4.75L83 72.5h-1v.5l5.75 5.63L98.13 88l13.12 12.13.63 3-1.63 2.5-1.75-.25L97 96.63l-4.5-3.88-10-8.37h-.62v.87l2.25 3.38L96.38 107l.62 5.63-.87 1.75-3.25 1.12-3.38-.62-7.25-10-7.37-11.38-6-10.12-.63.5-3.62 37.75L63 123.5l-3.75 1.5-3.12-2.37z" />
      <path d="M200.17 110.63q-14.7 0-26.19-5.82a44 44 0 0 1-17.87-16.44q-6.44-10.56-6.44-24.25 0-14.56 6.56-25.87a46 46 0 0 1 18.31-17.56q11.7-6.32 26.57-6.32 8.94 0 17.8 1.94a51 51 0 0 1 15.7 5.88v20.56h-5.63q-2.37-11.31-9.31-16.44-6.88-5.12-18.81-5.12-11.44 0-19 5.12t-11.2 14.32q-3.61 9.12-3.62 21.24 0 11.94 4.06 21.44a34 34 0 0 0 12.07 15q8 5.5 19.25 5.5 7.63 0 13.06-3 5.5-3 9.25-8.19 3.75-5.25 7-12.87h5.88l-4 22.56q-6.5 4.2-15.5 6.25a80 80 0 0 1-17.94 2.06m43-6.7q3.69-.42 5.75-1.12a6.3 6.3 0 0 0 3.06-2q.94-1.25.94-3.19V29.57l-9.75-3.68v-4.2l19.62-7.3h5v83.25q0 1.93.94 3.18t3 2q2.13.7 5.81 1.13v5.44h-34.37zm57.19 6.7q-5.38 0-9.5-2a15.4 15.4 0 0 1-6.44-5.63 15.6 15.6 0 0 1-2.25-8.37q0-6.94 4.37-11.44 4.44-4.56 13.63-7.19l22.69-6.44v-6.81q0-6.69-3.2-10.12-3.12-3.44-9.3-3.44-5.44 0-8.63 3.31-3.12 3.3-3.12 9v5.63h-10.13a8 8 0 0 1-2.81-2.94 9 9 0 0 1-.94-4.13q0-4.43 3.44-8.12 3.44-3.75 9.31-5.94a37 37 0 0 1 12.88-2.19q8.75 0 14.87 2.63a20 20 0 0 1 9.31 7.75q3.2 5.12 3.19 12.37v29.69q0 2.2.88 3.5a6.5 6.5 0 0 0 3 2.13q2.12.76 5.87 1.18v5.44a31 31 0 0 1-10.44 1.94q-6.06 0-9.75-2.88-3.62-2.86-4.31-8.25a32 32 0 0 1-10.25 8.5 27.5 27.5 0 0 1-12.37 2.81m7.3-10q4 0 7.94-1.88a25 25 0 0 0 7.25-5.37V75.3l-17 5.06q-4.37 1.31-6.68 4.13a10 10 0 0 0-2.31 6.75 8.8 8.8 0 0 0 5.18 8.19q2.5 1.19 5.63 1.19m68.88 10q-10 0-15.19-5.07-5.18-5.12-5.18-14.94V58.38l-9.75-3.43v-4.19l19.69-6.94h4.93v44.25q0 5.94 3 8.81t9.25 2.88q4 0 8.56-1.81a33 33 0 0 0 8.63-5V58.38l-9.75-3.44v-4.19l19.69-6.94h4.94V92.5q0 2.2.87 3.5a6 6 0 0 0 3 2.06q2.06.75 5.88 1.25v5.44L405.4 110h-4.93V98.94a41 41 0 0 1-11.69 8.56q-6.37 3.13-12.25 3.13m82.19 0a30.3 30.3 0 0 1-15.19-3.82 28 28 0 0 1-10.5-10.62 30.7 30.7 0 0 1-3.81-15.25q0-11 4.56-19.44a32.5 32.5 0 0 1 12.94-13.06q8.31-4.63 19.25-4.63 3.57 0 7.25.75 3.75.75 7.06 2.13V29.56l-9.75-3.68v-4.2l19.63-7.3h5V92.5q0 2.2.87 3.5a6 6 0 0 0 3 2.06q2.07.75 5.88 1.25v5.44L485.23 110h-4.94v-8.56a35 35 0 0 1-10.25 6.81 29 29 0 0 1-11.31 2.38m6.13-10.07q3.75 0 7.8-1.56a32 32 0 0 0 7.63-4.37V56q-6.12-5-13.37-5-7.13 0-12.13 3.38a21 21 0 0 0-7.56 9.24 34 34 0 0 0-2.5 13.32q0 7.06 2.25 12.37a18.3 18.3 0 0 0 6.75 8.31q4.56 2.94 11.13 2.94m76.43 10.06q-9.18 0-16.56-4.18a30 30 0 0 1-11.56-11.63 34.4 34.4 0 0 1-4.13-16.87q0-9.5 4.25-17.31a32 32 0 0 1 11.63-12.32q7.44-4.5 16.5-4.5a29 29 0 0 1 12.81 2.88 27.5 27.5 0 0 1 9.94 8.06q4.06 5.19 5.37 11.88l-45.37 13.75q1.87 8.24 7.44 12.93 5.63 4.63 13.8 4.63 6.9 0 12.32-3.25 5.44-3.31 9.63-10l4.8 1.5a32.5 32.5 0 0 1-6.18 12.94 30 30 0 0 1-10.75 8.5q-6.38 3-13.94 3m12-45.87a22 22 0 0 0-2.87-7.31 14 14 0 0 0-4.88-4.88 12.6 12.6 0 0 0-6.56-1.75q-4.56 0-8.12 2.69-3.57 2.69-5.57 7.63a30 30 0 0 0-1.93 13z" />
    </svg>
  );
}

/** Claude's spark alone, cropped from the same artwork, for places where the name is already written beside it. */
export function ClaudeSpark({ className, title = "Claude" }: LogoProps) {
  return (
    <svg viewBox="0 0 125 125" role="img" aria-label={title} className={cn("size-5", className)}>
      <path fill="#D97757" d="m54.38 118.75 1.74-7.75 2-10 1.63-8 1.5-9.87.88-3.25-.13-.25-.62.12L53.88 90 42.5 105.38l-9 9.5-2.12.87-3.75-1.87.37-3.5 2.13-3L42.5 91.5l7.5-9.87L54.88 76l-.13-.75h-.25l-33 21.5-5.87.75L13 95.13l.38-3.88L14.62 90l9.88-6.87 24.63-13.75.37-1.25-.37-.63h-1.26l-4.12-.25-14-.37-12.12-.5-11.88-.63-3-.62L0 61.38l.25-1.88 2.5-1.62 3.63.24 7.87.63 11.88.75 8.62.5 12.75 1.38h2l.25-.88-.62-.5-.5-.5-12.38-8.25L23 42.5l-7-5.12-3.75-2.63-1.87-2.37-.76-5.26L13 23.38l4.63.38 1.12.25 4.63 3.63 9.87 7.62 13 9.63 1.88 1.5.87-.5v-.38l-.87-1.37-7-12.76-7.5-13L30.25 13l-.87-3.25q-.5-1.68-.5-3.75L32.74.75 34.88 0l5.24.75 2.13 1.88L45.5 10l5.13 11.63 8.12 15.75 2.38 4.74 1.24 4.26.5 1.37h.88V47l.63-9 1.25-10.87 1.25-14 .37-4 2-4.76 3.88-2.5 3 1.38 2.5 3.63-.38 2.25-1.37 9.62-3 15.13L72 44.12h1.13l1.25-1.37L79.5 36l8.63-10.75L91.88 21l4.5-4.75L99.25 14h5.38l3.87 5.88-1.75 6.12-5.5 7-4.62 5.88L90 47.75l-4 7.13.38.5h.87l14.88-3.26 8.12-1.37 9.5-1.62 4.38 2 .5 2-1.75 4.24-10.25 2.5-12 2.38-17.88 4.25-.25.13.25.37 8 .75 3.5.25h8.5l15.75 1.13 4.13 2.75 2.37 3.25-.37 2.62-6.38 3.13-8.5-2-20-4.75L83 72.5h-1v.5l5.75 5.63L98.13 88l13.12 12.13.63 3-1.63 2.5-1.75-.25L97 96.63l-4.5-3.88-10-8.37h-.62v.87l2.25 3.38L96.38 107l.62 5.63-.87 1.75-3.25 1.12-3.38-.62-7.25-10-7.37-11.38-6-10.12-.63.5-3.62 37.75L63 123.5l-3.75 1.5-3.12-2.37z" />
    </svg>
  );
}

export function NearAiLogo({ className, title = "NEAR AI" }: LogoProps) {
  return (
    <svg viewBox="0 0 730 138" fill="none" role="img" aria-label={title} className={cn("h-4 w-auto", className)}>
      <path fill="currentColor" d="M74.4.53c-14.52 0-25.07 3.43-34.03 11.33L24.54 25.55c-1.32 1.05-3.97 1.84-5.8.26-1.86-1.58-2.12-3.69-.54-5.8l8.45-12.63c1.31-1.85.26-4.22-2.11-4.22H4.22A4.17 4.17 0 0 0 0 7.38v123.24a4.17 4.17 0 0 0 4.22 4.22h21.1a4.17 4.17 0 0 0 4.23-4.22V61.1c0-31.86 26.64-36.86 36.66-36.86 21.37 0 29.02 15.27 29.02 26.86v79.52a4.17 4.17 0 0 0 4.22 4.22h21.1a4.17 4.17 0 0 0 4.23-4.22V48.46c0-29.5-19.26-47.93-50.4-47.93zM210.77 0c-40.89 0-67 25.02-67 59v18.7c0 35.8 26.11 60.3 67 60.3 36.14 0 61.47-18.7 64.1-43.98.27-2.63-1.58-4.48-4.22-4.48h-20.57a4 4 0 0 0-3.96 2.9c-2.64 8.43-15.04 21.07-35.35 21.07s-39.3-14.75-39.05-35.82l.27-23.43c.26-17.65 18.73-29.76 38.78-29.76 18.2 0 35.88 10.28 37.72 27.13a3.85 3.85 0 0 1-3.11 4.08l-59.15 11.46a5.4 5.4 0 0 0-4.22 5.26v.26c0 2.37 2.37 4.48 5.8 4.48h84.95a4.2 4.2 0 0 0 4.22-4.22V56.36c0-31.33-27.17-56.35-66.21-56.35M357.97 0c-32.98 0-61.47 19.23-61.47 44.5 0 2.11 1.85 3.7 4.22 3.7h21.37c2.1 0 3.69-1.59 3.96-3.7 2.1-11.58 16.09-20 31.13-20 17.93 0 30.07 11.06 30.07 30.02v22.91c0 23.44-17.41 35.29-39.05 35.29-16.88 0-26.64-6.32-26.64-16.6 0-8.95 4.75-16.59 24.27-21.06l28.22-7.64c2.9-.79 3.96-3.16 3.43-5.8-.26-2.1-2.63-3.15-4.75-3.15h-29.28c-24.8 0-49.86 15.8-49.86 38.97v3.68c0 23.7 22.43 36.08 48.02 36.08 16.35 0 30.33-6.32 39.04-13.7l12.93-11.05c2.1-1.85 4.22-1.85 6.06 0 1.58 1.57 1.05 3.95-.27 5.79l-7.91 12.38c-1.32 1.84-.27 4.21 2.11 4.21h19a4.17 4.17 0 0 0 4.22-4.21v-79.8c0-30.54-21.9-50.82-58.84-50.82zm172.78 3.17H501.2c-10.28 0-20.31 6.32-27.43 12.38l-11.6 10c-1.33 1.06-3.7 1.85-5.29.53-1.85-1.32-2.64-3.95-1.05-6.06l8.44-12.64c1.32-1.84.27-4.21-2.1-4.21h-19.8a4.17 4.17 0 0 0-4.21 4.21v123.25a4.17 4.17 0 0 0 4.22 4.21H464a4.16 4.16 0 0 0 4.22-4.21v-63.2c0-27.13 11.08-39.24 35.09-39.24h27.43a4.17 4.17 0 0 0 4.23-4.22V7.38a4.17 4.17 0 0 0-4.23-4.21" />
      <path fill="#0091FD" d="M612.82 84.53h37.54c1.03 0 1.5-.55 1.21-1.58l-19-56.07c-.47-1.2-1.49-1.2-1.86 0l-19 56.07c-.38 1.03.09 1.58 1.11 1.58m36.24-78.2 46.02 123.86c.83 2.51-.75 4.65-3.26 4.65h-19.1a3.7 3.7 0 0 1-3.73-2.6l-9.68-27.34a1.7 1.7 0 0 0-1.68-1.12h-52.07c-.75 0-1.4.38-1.68 1.12l-9.6 27.15c-.65 1.86-1.95 2.8-3.81 2.8h-19c-2.62 0-4.2-2.24-3.27-4.66L614.13 6.33a4.6 4.6 0 0 1 4.66-3.16h25.61c2.24 0 3.91 1.02 4.66 3.16m58.96-3.16h18.35A3.6 3.6 0 0 1 730 6.79v124.43a3.6 3.6 0 0 1-3.63 3.62h-18.35a3.6 3.6 0 0 1-3.64-3.62V6.79a3.6 3.6 0 0 1 3.64-3.62" />
    </svg>
  );
}

/** A one-colour logo file drawn in the current text colour (a CSS mask over `bg-current`). */
function MaskLogo({ src, ratio, title, className }: { src: string; ratio: number; title: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={title}
      className={cn("inline-block h-4 shrink-0 bg-current", className)}
      style={{
        aspectRatio: ratio,
        maskImage: `url(${src})`,
        WebkitMaskImage: `url(${src})`,
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskPosition: "left center",
        WebkitMaskPosition: "left center",
      }}
    />
  );
}

export const McpLogo = ({ className, title = "Model Context Protocol" }: LogoProps) => (
  <MaskLogo src="/brands/mcp.svg" ratio={1338 / 195} title={title} className={className} />
);

/** MCP's mark alone, cropped from its logo file (public/brands/mcp-mark.svg), for rows that pair a mark with a name. */
export const McpMark = ({ className, title = "Model Context Protocol" }: LogoProps) => (
  <MaskLogo src="/brands/mcp-mark.svg" ratio={1} title={title} className={cn("size-5", className)} />
);

export const X402Logo = ({ className, title = "x402" }: LogoProps) => (
  <MaskLogo src="/brands/x402.svg" ratio={486.3 / 187.4} title={title} className={className} />
);

export const ConcordiumWordmark = ({ className, title = "Concordium" }: LogoProps) => (
  <MaskLogo src="/brands/concordium.svg" ratio={607 / 76} title={title} className={className} />
);

/** A2A's logo keeps its own blue, which reads on light and dark grounds. */
export function A2aLogo({ className, title = "A2A (Agent2Agent)" }: LogoProps) {
  // eslint-disable-next-line @next/next/no-img-element -- a small static SVG; next/image adds nothing here.
  return <img src="/brands/a2a.svg" alt={title} width={794} height={198} loading="lazy" decoding="async" className={cn("h-5 w-auto", className)} />;
}

/** A2A's mark alone, cropped from its logo file (public/brands/a2a-mark.svg), in its own blue. */
export function A2aMark({ className, title = "A2A (Agent2Agent)" }: LogoProps) {
  // eslint-disable-next-line @next/next/no-img-element -- a small static SVG; next/image adds nothing here.
  return <img src="/brands/a2a-mark.svg" alt={title} width={205} height={198} loading="lazy" decoding="async" className={cn("inline-block size-5 shrink-0", className)} />;
}

/** Hermes Agent's app icon, its standard light tile (it stands out on the site's dark grounds). */
export function HermesIcon({ className, title = "Hermes Agent" }: LogoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a static SVG icon; next/image adds nothing here.
    <img src="/brands/hermes-agent.svg" alt={title} width={1024} height={1024} loading="lazy" decoding="async" className={cn("inline-block size-6 shrink-0", className)} />
  );
}

/** Hermes Agent: its icon beside its name, as Nous Research shows it. */
export function HermesLogo({ className, title = "Hermes Agent" }: LogoProps) {
  return (
    <span role="img" aria-label={title} className={cn("inline-flex items-center gap-1.5 font-semibold tracking-tight", className)}>
      <HermesIcon title="" className="size-[1.4em]" />
      <span aria-hidden>Hermes Agent</span>
    </span>
  );
}

export type Brand = "claude" | "hermes" | "mcp" | "a2a" | "x402" | "concordium" | "near-ai" | "near";

/** A brand's logo by name, at text size: for tags and rows that name an integration. */
export function BrandLogo({ brand, className }: { brand: Brand; className?: string }) {
  switch (brand) {
    case "claude":
      return <ClaudeLogo className={cn("h-[1.05em]", className)} />;
    case "hermes":
      return <HermesLogo className={className} />;
    case "mcp":
      return <McpLogo className={cn("h-[1.4em]", className)} />;
    case "a2a":
      return <A2aLogo className={cn("h-[1.5em]", className)} />;
    case "x402":
      return <X402Logo className={cn("h-[1.1em]", className)} />;
    case "concordium":
      return <ConcordiumWordmark className={cn("h-[0.75em]", className)} />;
    case "near-ai":
      return <NearAiLogo className={cn("h-[0.85em]", className)} />;
    case "near":
      // NEAR the chain (wallets, USDC on NEAR), not NEAR AI.
      return (
        <span className={cn("inline-flex items-center gap-1 font-medium", className)}>
          <NearLogo className="size-[0.9em]" />
          NEAR
        </span>
      );
  }
}

/* ---------------------------------------------------------------- agent clients */

// The clients on /agents/integrations. One-colour marks come from Simple Icons (CC0), each
// traced from that brand's own published file (its source is recorded in the Simple Icons data):
// Cursor (cursor.com/brand), GitHub Copilot (Primer's copilot icon), Google Gemini, Zed
// (zed-industries/zed assets), n8n (guidelines.n8n.design), LangChain, Cline (cline.bot
// branding), OpenCode (anomalyco/opencode identity), Windsurf (windsurf.com/brand), Meta.
// OpenAI's blossom is cropped from openai.com's favicon, Grok's mark from grok.com's favicon,
// Goose's tile is block/goose's app icon and OpenClaw's lobster is openclaw.ai's favicon.

const mark = (src: string, title: string) =>
  function Mark({ className, title: label = title }: LogoProps) {
    return <MaskLogo src={src} ratio={1} title={label} className={cn("size-5", className)} />;
  };

export const CursorMark = mark("/brands/cursor.svg", "Cursor");
export const OpenAiMark = mark("/brands/openai.svg", "OpenAI");
export const GeminiMark = mark("/brands/gemini.svg", "Gemini");
export const OpenCodeMark = mark("/brands/opencode.svg", "OpenCode");
export const ClineMark = mark("/brands/cline.svg", "Cline");
export const WindsurfMark = mark("/brands/windsurf.svg", "Windsurf");
export const ZedMark = mark("/brands/zed.svg", "Zed");
export const CopilotMark = mark("/brands/github-copilot.svg", "GitHub Copilot");
export const GrokMark = mark("/brands/grok.svg", "Grok");
export const MetaMark = mark("/brands/meta.svg", "Meta");
export const N8nMark = mark("/brands/n8n.svg", "n8n");
export const LangChainMark = mark("/brands/langchain.svg", "LangChain");

/** A logo file shown as it is, in its own colours. */
function FileMark({ src, title, className }: { src: string; title: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small static SVG; next/image adds nothing here.
  return <img src={src} alt={title} width={64} height={64} loading="lazy" decoding="async" className={cn("inline-block size-5 shrink-0", className)} />;
}

export const GooseMark = ({ className, title = "Goose" }: LogoProps) => <FileMark src="/brands/goose.svg" title={title} className={className} />;
export const OpenClawMark = ({ className, title = "OpenClaw" }: LogoProps) => <FileMark src="/brands/openclaw.svg" title={title} className={className} />;
