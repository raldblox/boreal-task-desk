import { Bone, PageSkeleton, PanelSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading the form">
      <div aria-hidden className="flex max-w-2xl flex-col gap-5">
        <Bone className="h-24 w-full rounded-lg" />
        <Bone className="h-11 w-full rounded-lg" />
        <Bone className="h-11 w-full rounded-lg" />
        <PanelSkeleton lines={2} />
      </div>
    </PageSkeleton>
  );
}
