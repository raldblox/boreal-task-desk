import type { MetadataRoute } from "next";

import { SITE } from "@/content/agent-guide";
import { INTEGRATIONS } from "@/content/integrations";

// The public pages, plus the agent-readable guides.
const PAGES: { path: string; priority: number; changeFrequency: "daily" | "weekly" | "monthly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/opportunities", priority: 0.9, changeFrequency: "weekly" },
  { path: "/business", priority: 0.9, changeFrequency: "weekly" },
  { path: "/tasks", priority: 0.9, changeFrequency: "daily" },
  { path: "/tasks/examples", priority: 0.7, changeFrequency: "monthly" },
  { path: "/guide/paypal-verification", priority: 0.6, changeFrequency: "monthly" },
  { path: "/agents", priority: 0.9, changeFrequency: "weekly" },
  { path: "/agents/integrations", priority: 0.8, changeFrequency: "weekly" },
  // One setup guide per agent client (content/integrations.ts).
  ...INTEGRATIONS.map((i) => ({ path: `/agents/${i.slug}`, priority: 0.7, changeFrequency: "monthly" as const })),
  { path: "/check", priority: 0.8, changeFrequency: "monthly" },
  { path: "/check/sample", priority: 0.5, changeFrequency: "monthly" },
  { path: "/post", priority: 0.8, changeFrequency: "monthly" },
  { path: "/faq", priority: 0.7, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.6, changeFrequency: "monthly" },
  { path: "/rules", priority: 0.6, changeFrequency: "monthly" },
  { path: "/team", priority: 0.5, changeFrequency: "monthly" },
  { path: "/trust", priority: 0.6, changeFrequency: "daily" },
  { path: "/verify", priority: 0.5, changeFrequency: "monthly" },
  { path: "/features", priority: 0.7, changeFrequency: "monthly" },
  { path: "/roadmap", priority: 0.4, changeFrequency: "monthly" },
  { path: "/agents.md", priority: 0.6, changeFrequency: "weekly" },
  { path: "/llms.txt", priority: 0.5, changeFrequency: "weekly" },
  { path: "/status", priority: 0.3, changeFrequency: "daily" },
  { path: "/terms", priority: 0.2, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "monthly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map(({ path, priority, changeFrequency }) => ({ url: `${SITE}${path}`, priority, changeFrequency }));
}
