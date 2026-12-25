/** Browser only: shrinks photos before upload and sends them to be read. */
import type { DocumentKind, DocumentTypes } from "../documents/schemas";
import { draftFromRead, type Draft } from "./draft";

const LONG_EDGE = 2000;

export type ReadProblem = "photo_unreadable" | "read_failed" | "offline" | "nothing_found" | "too_many" | "live_off";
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
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new ReadError("photo_unreadable");
  return blob;
}

export async function readPhotos(kind: DocumentKind, photos: Blob[], signal?: AbortSignal): Promise<Draft> {
  const form = new FormData();
  form.append("kind", kind);
  photos.forEach((photo, i) => form.append("page", photo, `page${i + 1}.jpg`));
  let response: Response;
  try {
    response = await fetch("/api/vision", { method: "POST", body: form, signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ReadError("offline");
  }
  const body = (await response.json().catch(() => null)) as { document?: DocumentTypes[DocumentKind] } | null;
  if (signal?.aborted) throw new DOMException("cancelled", "AbortError");
  if (response.status === 429) throw new ReadError("too_many");
  if (response.status === 503) throw new ReadError("live_off");
  if (!response.ok || !body?.document) throw new ReadError("read_failed");
  const draft = draftFromRead(kind, body.document);
  const nothing = draft.rows.length === 0 && Object.values(draft.fields).every((f) => !f.value && !f.source);
  if (nothing) throw new ReadError("nothing_found");
  return draft;
}
