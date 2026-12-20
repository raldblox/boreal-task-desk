import { PageSkeleton, TaskListSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <PageSkeleton label="Finding open tasks">
      <TaskListSkeleton />
    </PageSkeleton>
  );
}
