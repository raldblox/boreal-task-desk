import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Container, PageHero } from "@/components/page";
import { NETWORK } from "@/content/agent-guide";

import { VerifyForm } from "./verify-form";

export const metadata: Metadata = {
  title: "Verify a record",
  alternates: { canonical: "/verify" },
  description: "Check a boreal.work task's accountability record: recompute its hash and read its anchor on Concordium, live.",
};

type Props = { searchParams: Promise<{ task?: string }> };

async function Form({ searchParams }: Props) {
  const { task } = await searchParams;
  return <VerifyForm initial={typeof task === "string" ? task.slice(0, 64) : ""} />;
}

export default function VerifyPage(props: Props) {
  return (
    <>
      <PageHero
        kicker="Verify"
        title="Check a record yourself"
        lede={
          <p>
            Paste a task&apos;s ID or its accountability record. This page recomputes the record&apos;s SHA-256 and its hash chain, then reads
            the anchor transaction from a Concordium {NETWORK} node, now. The JSON and the chain are enough: you don&apos;t have to trust
            boreal.work&apos;s database. <Link className="underline underline-offset-2" href="/trust">How it works</Link>.
          </p>
        }
      />
      <Container className="max-w-3xl pb-20">
        <Suspense fallback={null}>
          <Form {...props} />
        </Suspense>
      </Container>
    </>
  );
}
