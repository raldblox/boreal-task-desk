"use client";

import dynamic from "next/dynamic";

import { LoadingPanel } from "@/components/loader";

import type { MyInsightsProps } from "./my-insights";

// AG Studio loads only here, in the browser, for people who open their report.
const MyInsights = dynamic(() => import("./my-insights"), {
  ssr: false,
  loading: () => <InsightsSkeleton />,
});

export function InsightsSkeleton() {
  return <LoadingPanel className="h-[860px]" label="Loading your report" />;
}

export function InsightsLoader(props: MyInsightsProps) {
  return <MyInsights {...props} />;
}
