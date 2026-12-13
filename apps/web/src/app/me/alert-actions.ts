"use server";

import { refresh } from "next/cache";

import { getDesk } from "@/server/desk";
import { workerFromSession } from "@/server/session";

/** Turns off one of the signed-in worker's job alerts (`id`), or all of them. */
export async function stopMyAlerts(form: FormData): Promise<void> {
  const worker = await workerFromSession();
  if (worker?.role !== "worker") return;
  const id = form.get("id");
  await getDesk().stopWorkerAlerts(worker.workerId, typeof id === "string" && id ? id : undefined);
  refresh();
}
