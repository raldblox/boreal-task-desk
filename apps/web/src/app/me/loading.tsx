import { PageSkeleton, PanelSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Loading your account">
      <div className="grid gap-4 md:grid-cols-2">
        <PanelSkeleton lines={4} />
        <PanelSkeleton lines={4} />
      </div>
    </PageSkeleton>
  );
}
