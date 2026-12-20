// Where a task is done. An in-person task happens somewhere: a worker goes there, and photos are
// checked against its place and the claim's challenge word. A remote task is done from a screen,
// anywhere: it has no place, and its result is text or a file. The kind says nothing about who
// may see a task (team visibility is separate) or who may do it (`fulfillers`).

export const TASK_KINDS = ["in_person", "remote"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

/** Result formats a remote task can ask for: no photo, since a photo is evidence of being somewhere. */
export const REMOTE_RESULT_FORMATS = ["text", "file"] as const;

/** True for a task done from a screen, anywhere. Use this, not `place === null`: an in-person task may have no single place. */
export function isRemoteTask(task: { kind: TaskKind | string }): boolean {
  return task.kind === "remote";
}

/** Why a task's shape doesn't fit its kind, or null when it does. */
export function kindProblem(task: { kind: TaskKind; resultFormat: string; place?: unknown; video?: boolean }): string | null {
  if (task.video && (task.kind !== "in_person" || task.resultFormat !== "photo")) return "a video can only be asked for on an in-person photo task";
  if (task.kind !== "remote") return null;
  if (task.place) return "a remote task has no place; post it in person to give one";
  if (!(REMOTE_RESULT_FORMATS as readonly string[]).includes(task.resultFormat)) {
    return "a remote task's result is text or a file; a photo result needs an in-person task";
  }
  return null;
}

export const TASK_KIND_LABEL: Record<TaskKind, string> = { in_person: "In person", remote: "Remote" };
