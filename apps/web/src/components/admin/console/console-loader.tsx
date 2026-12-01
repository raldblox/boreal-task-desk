"use client";

import dynamic from "next/dynamic";

import { LoadingPanel } from "@/components/loader";

import type { MoneyConsoleProps } from "./money-console";

// AG Studio is large and browser-only, so it loads here, on the console page alone, after the
// page has rendered.
const MoneyConsole = dynamic(() => import("./money-console"), {
  ssr: false,
  loading: () => <ConsoleSkeleton />,
});

export function ConsoleSkeleton() {
  return <LoadingPanel className="h-[calc(100dvh-7.5rem)] min-h-[720px]" label="Loading the money console" />;
}

export function ConsoleLoader(props: MoneyConsoleProps) {
  return <MoneyConsole {...props} />;
}
