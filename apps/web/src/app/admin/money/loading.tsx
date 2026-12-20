import { Bone, RowsSkeleton, SkeletonRegion } from "@/components/skeletons";

// Sits inside the admin layout, which has already run the gate and drawn the nav.
export default function Loading() {
  return (
    <SkeletonRegion label="Loading">
      <div aria-hidden className="flex flex-col gap-4">
        <Bone className="h-6 w-48" />
        <RowsSkeleton />
      </div>
    </SkeletonRegion>
  );
}
