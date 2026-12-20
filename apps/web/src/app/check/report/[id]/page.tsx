import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CaptureSummary } from "@/components/capture-summary";
import { LoadingPanel } from "@/components/loader";
import { Container, PAGE_TOP } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { loadReport, shareToken, validShareToken } from "@/server/check-report";

import { ShareLink } from "./share-link";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> };

export const metadata: Metadata = {
  title: "Site check report",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// The same moment for everyone who opens a shared link, whatever their clock says.
const utc = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
const at = (d: Date | string) => `${utc.format(new Date(d))} UTC`;

const isVideo = (path: string, types: Map<string, string>) => (types.get(path) ?? "").startsWith("video/") || /\.(mp4|webm|mov)$/i.test(path);

async function Report({ params, searchParams }: Props) {
  const { id } = await params;
  const { k } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const report = await loadReport(id, k);
  if (!report) notFound();
  const { task, submission, verdict, owner } = report;
  const token = validShareToken(id, k) ? k! : null;
  const fileUrl = (path: string) => `/check/report/${id}/file?f=${encodeURIComponent(path)}${token ? `&k=${encodeURIComponent(token)}` : ""}`;
  const capture = submission?.capture ?? null;
  const types = new Map((capture?.records ?? []).map((r) => [r.path, r.contentType]));
  const paths = submission?.fileUrls ?? [];
  const videos = paths.filter((p) => isVideo(p, types));
  const photos = paths.filter((p) => !isVideo(p, types));
  const photoTimes = (capture?.records ?? []).filter((r) => !isVideo(r.path, types)).map((r) => r.takenAt ?? r.receivedAt);
  const finding = capture?.finding;
  const share = owner ? shareToken(id) : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <p className="font-mono text-xs tracking-[0.18em] text-primary uppercase">Site check report</p>
        <h1 className="text-3xl font-light tracking-tight md:text-4xl">{task.place?.label ?? "Site check"}</h1>
        <p className="text-sm text-muted-foreground">Ordered {at(task.createdAt)}. An independent pilot, in beta.</p>
        {share && <ShareLink path={`/check/report/${id}?k=${share}`} />}
      </div>

      {verdict ? (
        <section
          className={`flex flex-col gap-2 rounded-2xl border p-5 ${verdict.outcome === "pass" ? "border-primary/30 bg-primary-soft/40" : "border-destructive/30 bg-destructive/5"}`}
        >
          <p className="text-lg font-semibold">{verdict.outcome === "pass" ? "Passed review" : "Failed review"}</p>
          <p className="whitespace-pre-wrap">{verdict.reasoning}</p>
          <p className="text-sm text-muted-foreground">Reviewed {at(verdict.at)}</p>
        </section>
      ) : (
        <section className="rounded-2xl border bg-card p-5">
          <p className="font-semibold">{submission ? "Waiting for the reviewer's verdict" : "Not done yet"}</p>
          <p className="text-sm text-muted-foreground">
            {submission
              ? "The photos and video are in. This page updates when the verdict lands."
              : "A verified person hasn't gone yet. This page fills in when they do."}
          </p>
        </section>
      )}

      {submission && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-light tracking-tight">Photos and video</h2>
          {videos.map((path) => (
            <video key={path} controls playsInline preload="metadata" className="max-h-[32rem] w-full rounded-xl border bg-black">
              <source src={fileUrl(path)} type={types.get(path) || undefined} />
              Your browser can&apos;t play this video.
            </video>
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            {photos.map((path, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route
              <img key={path} src={fileUrl(path)} alt={`Photo ${i + 1} taken at the address`} className="max-h-[28rem] w-full rounded-xl border object-contain" />
            ))}
          </div>
          {submission.text && (
            <div className="flex flex-col gap-1">
              <h3 className="font-medium">Written answers</h3>
              <p className="whitespace-pre-wrap">{submission.text}</p>
            </div>
          )}
        </section>
      )}

      {submission && (
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-light tracking-tight">When and where</h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {finding?.challengeWord && (
              <li>
                Challenge word, shown in the video: <span className="font-mono">{finding.challengeWord}</span>
              </li>
            )}
            {photoTimes.length > 0 && <li>Photos taken: {photoTimes.map((t) => at(t)).join(" · ")}</li>}
            {finding && (
              <li>
                {finding.distanceM === null
                  ? "No usable location came with the photos, so the distance from the pin can't be told."
                  : `Taken ${finding.distanceM} m from the pin, ${finding.inArea ? "inside" : "outside"} the ${finding.place?.radiusM ?? task.place?.radiusM} m radius.`}
              </li>
            )}
          </ul>
          <CaptureSummary capture={capture} claimedAt={task.claimedAt} />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-light tracking-tight">The checks</h2>
        <ul className="list-disc pl-5">
          {task.acceptanceCriteria.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>

      <p className="text-sm text-muted-foreground">Photos are taken from public places; ask us to blur anything personal.</p>
      <div className="flex flex-wrap items-center gap-3 border-t pt-5 text-sm">
        <Badge variant="secondary">boreal.work</Badge>
        <Link href="/check" className="text-primary underline-offset-4 hover:underline">
          Get a place checked before you pay
        </Link>
      </div>
    </div>
  );
}

export default function CheckReportPage(props: Props) {
  return (
    <main className="flex-1">
      <Container className={`${PAGE_TOP} max-w-3xl pb-16`}>
        <Suspense fallback={<LoadingPanel className="h-96" />}>
          <Report {...props} />
        </Suspense>
      </Container>
    </main>
  );
}
