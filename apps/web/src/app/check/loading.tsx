import { PageSkeleton, PanelSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading">
      <PanelSkeleton lines={4} className="max-w-2xl" />
    </PageSkeleton>
  );
}
