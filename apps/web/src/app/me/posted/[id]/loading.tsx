import { Container, PAGE_TOP } from "@/components/page";
import { Bone, SkeletonRegion, TaskPageSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading your task">
      <main className="flex-1">
        <Container className={`flex flex-col gap-8 ${PAGE_TOP} pb-10 md:pb-14`}>
          <Bone className="h-4 w-24" />
          <TaskPageSkeleton />
        </Container>
      </main>
    </SkeletonRegion>
  );
}
