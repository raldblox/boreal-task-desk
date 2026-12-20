import { Container, PAGE_TOP } from "@/components/page";
import { cn } from "@/lib/utils";

// Loading shapes for loading.tsx files. Muted blocks that pulse, and stand still for people who
// ask for less motion (motion-safe). Each one keeps the room its real content takes, so the page
// doesn't jump when the data lands. Server components, no data.

/** One muted block. Size it with className. */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block rounded-md bg-muted motion-safe:animate-pulse", className)} />;
}

/** Wraps a skeleton page so screen readers hear one "Loading" and nothing else. */
export function SkeletonRegion({ label = "Loading", children }: { label?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" className="contents">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** A page title: a small label, a large heading and a line or two under it. */
export function PageHeaderSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-4", className)}>
      <Bone className="h-3 w-28" />
      <Bone className="h-9 w-3/4 max-w-xl sm:h-11" />
      <Bone className="h-4 w-full max-w-2xl" />
      <Bone className="h-4 w-2/3 max-w-xl" />
    </div>
  );
}

/** The shape of task-card.tsx: description and pay, a meta row, then a footer line and arrow. */
export function TaskCardSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-5 rounded-2xl border bg-card p-6">
      <div className="flex items-start justify-between gap-6">
        <span className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Bone className="h-5 w-full" />
          <Bone className="h-5 w-4/5" />
          <Bone className="h-4 w-1/2" />
        </span>
        <Bone className="h-9 w-20 shrink-0" />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <Bone className="h-4 w-20" />
        <Bone className="h-4 w-24" />
        <Bone className="h-4 w-28" />
      </div>
      <div className="mt-auto flex items-end justify-between gap-4 border-t pt-4">
        <Bone className="h-3.5 w-40" />
        <Bone className="size-5 rounded-full" />
      </div>
    </div>
  );
}

/** A grid of task cards, two across from `lg`. */
export function TaskListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden className="grid gap-4 lg:grid-cols-2">
      {Array.from({ length: count }, (_, i) => (
        <TaskCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** A bordered panel with a heading line and some text lines. */
export function PanelSkeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-3 rounded-2xl border bg-card p-5", className)}>
      <Bone className="h-4 w-1/3" />
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} className={cn("h-3.5", i === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}

/** The two-column task page (tasks/[id], me/posted/[id]): the story on the left, a side card on the right. */
export function TaskPageSkeleton() {
  return (
    <div aria-hidden className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Bone className="h-6 w-24 rounded-full" />
          <Bone className="h-9 w-full sm:h-11" />
          <Bone className="h-9 w-2/3 sm:h-11" />
        </div>
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className="flex flex-col gap-2">
              <Bone className="h-1.5 rounded-full" />
              <Bone className="h-3 w-3/4" />
            </span>
          ))}
        </div>
        <PanelSkeleton lines={4} />
        <PanelSkeleton lines={3} />
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
          <Bone className="h-10 w-32" />
          <Bone className="h-3.5 w-1/2" />
          <Bone className="h-11 w-full rounded-lg" />
        </div>
        <PanelSkeleton lines={3} />
      </div>
    </div>
  );
}

/** A whole page in the site's width: the header, then whatever the route puts under it. */
export function PageSkeleton({ label, back = false, children }: { label?: string; back?: boolean; children?: React.ReactNode }) {
  return (
    <SkeletonRegion label={label}>
      <main className="flex-1">
        <Container className={`flex flex-col gap-8 ${PAGE_TOP} pb-10 md:pb-14`}>
          {back && <Bone className="h-4 w-24" />}
          <PageHeaderSkeleton />
          {children}
        </Container>
      </main>
    </SkeletonRegion>
  );
}

/** Table-ish rows for admin lists. */
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-2 rounded-xl border p-3">
      {Array.from({ length: rows }, (_, i) => (
        <Bone key={i} className="h-8 w-full" />
      ))}
    </div>
  );
}
