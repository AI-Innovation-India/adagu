/** Browser only: shrinks photos before upload and sends them to be read. */
import type { DocumentKind, DocumentTypes } from "../documents/schemas";
import { draftFromRead, type Draft } from "./draft";

/** The smallest size that read every photographed test document correctly; 1600 misread one rate unit. See docs/photo-size.md. */
const LONG_EDGE = 1700;
const JPEG_QUALITY = 0.8;

export type ReadProblem = "photo_unreadable" | "read_failed" | "offline" | "no_reply" | "nothing_found" | "too_many" | "live_off";
export class ReadError extends Error {
  constructor(readonly problem: ReadProblem) {
    super(problem);
  }
}

/** Redraws the photo, which also drops its EXIF data, including any location. */
export async function shrink(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ReadError("photo_unreadable");
  }
  const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new ReadError("photo_unreadable");
  context.fillStyle = "#fff"; // a transparent PNG would turn black as a JPEG
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", JPEG_QUALITY));
  if (!blob) throw new ReadError("photo_unreadable");
  return blob;
}

/** Not randomUUID: browsers only offer that on https and localhost. */
export const randomId = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** An upload can go out on a connection that has died without the browser noticing. */
export const FIRST_WAIT_MS = 25_000;
/** Longer, because by now the likelier reason is a slow reading or a slow network. */
export const SECOND_WAIT_MS = 60_000;

/** The last photos sent without getting an answer, so that "Try again" also shares their reading. */
let unanswered: { kind: DocumentKind; photos: Blob[]; id: string } | null = null;

function requestId(kind: DocumentKind, photos: Blob[]): string {
  const same = unanswered?.kind === kind && unanswered.photos.length === photos.length && unanswered.photos.every((p, i) => p === photos[i]);
  if (!same) unanswered = { kind, photos, id: randomId() };
  return unanswered!.id;
}

/** One upload with its whole reply, or null when none came in time. */
async function send(form: FormData, waitMs: number, init: RequestInit, signal?: AbortSignal) {
  const stop = new AbortController();
  const cancel = () => stop.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener("abort", cancel);
  let late = false;
  const timer = setTimeout(() => { late = true; cancel(); }, waitMs);
  try {
    const response = await fetch("/api/vision", { ...init, method: "POST", body: form, signal: stop.signal });
    const body: unknown = await response.json().catch((error: unknown) => {
      if (stop.signal.aborted) throw error;
      return null; // an answer, but not ours
    });
    return { response, body };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (late) return null;
    throw new ReadError("offline");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

export async function readPhotos(kind: DocumentKind, photos: Blob[], signal?: AbortSignal, onRetry?: () => void): Promise<Draft> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("request_id", requestId(kind, photos));
  photos.forEach((photo, i) => form.append("page", photo, `page${i + 1}.jpg`));
  let answer = await send(form, FIRST_WAIT_MS, {}, signal);
  if (!answer) {
    onRetry?.();
    // A plain retry would reuse the same dead connection. Browsers keep requests without
    // credentials on connections of their own, so this opens a new one. The app has no cookies.
    // The tiny request on the old one makes the browser find out now that it is dead, about 10 s in
    // Chrome. Otherwise opening the ticket page after the reading would be what waits for that.
    void fetch("/", { method: "HEAD", cache: "no-store" }).catch(() => {});
    answer = await send(form, SECOND_WAIT_MS, { credentials: "omit" }, signal);
  }
  if (!answer) throw new ReadError("no_reply");
  const { response } = answer;
  const body = answer.body as { document?: DocumentTypes[DocumentKind] } | null;
  if (signal?.aborted) throw new DOMException("cancelled", "AbortError");
  if (response.status === 429) throw new ReadError("too_many");
  if (response.status === 503) throw new ReadError("live_off");
  if (!response.ok || !body?.document) throw new ReadError("read_failed");
  unanswered = null;
  const draft = draftFromRead(kind, body.document);
  const nothing = draft.rows.length === 0 && Object.values(draft.fields).every((f) => !f.value && !f.source);
  if (nothing) throw new ReadError("nothing_found");
  return draft;
}
