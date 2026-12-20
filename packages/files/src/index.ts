
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize } from "node:path";

import { del, get, put } from "@vercel/blob";

// Submission files live in a private Blob store, or on local disk under `pnpm dev:local`.
// Paths are `submissions/<task id>/<random>.<ext>`; only the API's file route reads them.

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  // A short video recorded in the page (up to 15 s): WebM from most browsers, MP4 from Safari.
  "video/webm": "webm",
  "video/mp4": "mp4",
};

function localDir(): string | null {
  if (process.env.FILE_STORAGE !== "local") return null;
  if (process.env.VERCEL) throw new Error("FILE_STORAGE=local is for local development only");
  const dir = process.env.LOCAL_UPLOAD_DIR;
  if (!dir) throw new Error("LOCAL_UPLOAD_DIR is not set");
  return dir;
}

export class FileRejected extends Error {}

/** File contents as a Response body accepts them. */
export type FileBody = Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array<ArrayBuffer>>;

export async function saveSubmissionFile(taskId: string, file: File): Promise<string> {
  const ext = TYPES[file.type];
  if (!ext) throw new FileRejected("upload a JPEG, PNG, WebP or PDF file, or a short video");
  if (file.size === 0) throw new FileRejected("the file is empty");
  if (file.size > MAX_BYTES) throw new FileRejected("the file is over 4 MB");

  const path = `submissions/${taskId}/${randomUUID()}.${ext}`;
  const dir = localDir();
  if (dir) {
    const target = join(/* turbopackIgnore: true */ dir, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, Buffer.from(await file.arrayBuffer()));
  } else {
    await put(path, file, { access: "private", contentType: file.type, addRandomSuffix: false });
  }
  return path;
}

/**
 * Saves a result file and records what the server knows of it: its SHA-256, size and type, when it
 * arrived, and the phone's location the browser sent with it. The shape is @boreal/core's
 * CaptureRecord.
 */
export async function saveCapturedFile(
  taskId: string,
  file: File,
  device: { lat: number; lng: number; accuracyM: number; at: string } | null,
  receivedAt: Date,
  /** The photo's own time and place, read in the browser before it was shrunk (which drops them). */
  photoMeta: { takenAt: string | null; lat: number | null; lng: number | null } | null = null,
) {
  const bytes = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const path = await saveSubmissionFile(taskId, file);
  // The web form re-encodes photos in the browser (to fit the upload), which drops their own
  // metadata, so it reads the photo's time and place first and sends them alongside. They are
  // the photo's own claim (editable, like any metadata): kept as evidence beside the server's
  // receipt time and the phone's location, and a photo taken before the claim goes to a person.
  const takenAt = photoMeta?.takenAt && !Number.isNaN(Date.parse(photoMeta.takenAt)) ? new Date(photoMeta.takenAt).toISOString() : null;
  const okCoord = (v: number | null | undefined, max: number) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max;
  const exifLocation = okCoord(photoMeta?.lat, 90) && okCoord(photoMeta?.lng, 180) ? { lat: photoMeta!.lat!, lng: photoMeta!.lng! } : null;
  return { path, sha256, bytes: bytes.length, contentType: file.type, receivedAt: receivedAt.toISOString(), device, takenAt, exifLocation };
}

export async function readSubmissionFile(path: string): Promise<{ body: FileBody; contentType: string } | null> {
  if (!path.startsWith("submissions/") || normalize(path).includes("..")) return null;
  const ext = path.split(".").pop() ?? "";
  const contentType = Object.entries(TYPES).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";

  const dir = localDir();
  if (dir) {
    try {
      return { body: new Uint8Array(await readFile(join(/* turbopackIgnore: true */ dir, path))), contentType };
    } catch {
      return null;
    }
  }
  const result = await get(path, { access: "private" });
  if (!result || result.statusCode !== 200) return null;
  return { body: result.stream as ReadableStream<Uint8Array<ArrayBuffer>>, contentType: result.blob.contentType };
}

/**
 * Deletes stored result files, for the retention job: 90 days after a task is final. A path
 * that is already gone is fine, so a run that stopped halfway can simply run again.
 */
export async function deleteSubmissionFiles(paths: string[]): Promise<void> {
  const safe = paths.filter((p) => p.startsWith("submissions/") && !normalize(p).includes(".."));
  if (safe.length === 0) return;
  const dir = localDir();
  if (dir) {
    await Promise.all(safe.map((p) => rm(join(/* turbopackIgnore: true */ dir, p), { force: true })));
    return;
  }
  await del(safe);
}

/** Reads a stored file fully, for jobs that need the bytes (like the AI reviewer). */
export async function readSubmissionBytes(path: string): Promise<{ bytes: Buffer; contentType: string } | null> {
  const file = await readSubmissionFile(path);
  if (!file) return null;
  return { bytes: Buffer.from(await new Response(file.body).arrayBuffer()), contentType: file.contentType };
}
