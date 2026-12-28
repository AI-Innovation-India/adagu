/** Browser only: shrinks photos before upload and sends them to be read. */
import type { DocumentKind, DocumentTypes } from "../documents/schemas";
import type { Box } from "./cover";
import { draftFromRead, type Draft } from "./draft";
import { newTrace, recordStep, reportFault, tracedFetch } from "./trace";

/** The smallest size that read every photographed test document correctly; 1600 misread one rate unit. See docs/photo-size.md. */
const LONG_EDGE = 1700;
const JPEG_QUALITY = 0.8;

export type ReadProblem = "photo_unreadable" | "read_failed" | "offline" | "no_reply" | "nothing_found" | "too_many" | "live_off" | "daily_cap";
export class ReadError extends Error {
  /** Shown with the error, to find it in the logs. */
  trace: string | null = null;
  constructor(readonly problem: ReadProblem) {
    super(problem);
  }
}

/** Redraws the photo, which also drops its EXIF data, including any location. The boxes become black pixels of the photo itself. */
export async function shrink(file: Blob, boxes: Box[] = []): Promise<Blob> {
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
  context.fillStyle = "#000";
  for (const { x, y, w, h } of boxes) { // outwards, to whole pixels
    const [left, top] = [Math.floor(x * canvas.width), Math.floor(y * canvas.height)];
    context.fillRect(left, top, Math.ceil((x + w) * canvas.width) - left, Math.ceil((y + h) * canvas.height) - top);
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", JPEG_QUALITY));
  if (!blob) throw new ReadError("photo_unreadable");
  return blob;
}

/** Not randomUUID: browsers only offer that on https and localhost. */
export const randomId = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * An upload is normally accepted in 1 to 2 s, and sending it again costs nothing, so the first
 * wait is short, for a dead connection. The later ones are for a slow network.
 */
export const UPLOAD_WAITS_MS = [6_000, 15_000, 45_000] as const;
export const POLL_MS = 2_000;
/** Longer than the server lets itself take, so a silence is the network's. */
export const POLL_WAIT_MS = 7_000;
/** Polls in a row without an answer before giving up. */
export const POLL_MISSES = 5;
/** Readings took 10 to 32 s. */
export const READ_LIMIT_MS = 90_000;

export type Step = "uploading" | "reading" | "almost";
export interface Progress { step: Step; /** The last request got no answer and is being sent again. */ retrying: boolean }

/** The last photos sent without getting an answer, so that "Try again" goes back to the same job. */
let unanswered: { kind: DocumentKind; photos: Blob[]; id: string } | null = null;

export const samePhotos = (a: Blob[], b: Blob[]) => a.length === b.length && a.every((photo, i) => photo === b[i]);

function requestId(kind: DocumentKind, photos: Blob[]): string {
  if (unanswered?.kind !== kind || !samePhotos(unanswered.photos, photos)) unanswered = { kind, photos, id: randomId() };
  return unanswered!.id;
}

interface Answer { status: number; body: { id?: string; state?: string; error?: string; document?: unknown } | null }

const cancelled = () => new DOMException("cancelled", "AbortError");

/** Sends requests one at a time, moving to another connection whenever one goes unanswered. */
function line(trace: string, signal?: AbortSignal) {
  let last: number | null = null;
  let apart = false;
  let offline = false;
  /** The whole answer, or null when none came in time or the server asks to be asked again. */
  async function ask(url: string, init: RequestInit, waitMs: number, step: "upload" | "extract"): Promise<Answer | null> {
    if (signal?.aborted) throw cancelled();
    const stop = new AbortController();
    const cancel = () => stop.abort();
    signal?.addEventListener("abort", cancel);
    const timer = setTimeout(cancel, waitMs);
    try {
      // Browsers keep requests without credentials on connections of their own, so this is how to
      // get away from one that has died unnoticed. The app has no cookies to lose.
      const request = { ...init, ...(apart && { credentials: "omit" as const }), signal: stop.signal };
      last = null;
      // Each upload is a step of its own. The many polls are one step, recorded when they end.
      const response = step === "upload" ? await tracedFetch(trace, step, url, request) : await fetch(url, { ...request, headers: { "x-trace": trace } });
      last = response.status;
      const body = await response.json().catch((error: unknown) => {
        if (stop.signal.aborted) throw error;
        return null; // an answer, but not ours
      }) as Answer["body"];
      offline = false;
      // Anything that is not in our own words comes from the platform in between, and may pass.
      if (response.status === 504 || (response.status >= 500 && !body?.error)) return null;
      return { status: response.status, body };
    } catch {
      if (signal?.aborted) throw cancelled();
      offline = !stop.signal.aborted;
      apart = !apart;
      // The tiny request makes the browser look at the old connection now, and drop it if dead.
      // Otherwise the next page to open would be what waits for that, about 10 s in Chrome.
      if (apart) void fetch("/", { method: "HEAD", cache: "no-store" }).catch(() => {});
      return null;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }
  return { ask, lastStatus: () => last, silence: () => new ReadError(offline ? "offline" : "no_reply") };
}

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((done, fail) => {
  const stop = () => { clearTimeout(timer); fail(cancelled()); };
  const timer = setTimeout(() => { signal?.removeEventListener("abort", stop); done(); }, ms);
  if (signal?.aborted) stop();
  else signal?.addEventListener("abort", stop, { once: true });
});

function refusal({ status, body }: Answer): ReadError {
  if (status === 429) return new ReadError("too_many");
  if (status === 503) return new ReadError(body?.error === "daily_cap" ? "daily_cap" : "live_off");
  unanswered = null; // it failed for good, so trying again needs a new job
  return new ReadError("read_failed");
}

/** Uploads the photos, then asks every 2 s until they are read. No request waits for the reading itself. */
export async function readPhotos(kind: DocumentKind, photos: Blob[], signal?: AbortSignal, onProgress: (progress: Progress) => void = () => {}): Promise<Draft> {
  const trace = newTrace(); // one for the whole reading
  const requests = line(trace, signal);
  let startedAt: number | null = null; // of the reading, once the upload is accepted
  const ended = (error: ReadProblem | null) => { if (startedAt !== null) recordStep({ trace, step: "extract", ms: Math.round(performance.now() - startedAt), status: requests.lastStatus(), error }); };
  try {
    const draft = await read(kind, photos, requests, signal, onProgress, () => { startedAt = performance.now(); });
    ended(null);
    return draft;
  } catch (error) {
    if (error instanceof ReadError) {
      error.trace = trace;
      ended(error.problem);
      void reportFault({ trace, step: startedAt === null ? "upload" : "extract", error: error.problem });
    }
    throw error;
  }
}

async function read(kind: DocumentKind, photos: Blob[], { ask, silence }: ReturnType<typeof line>, signal: AbortSignal | undefined, onProgress: (progress: Progress) => void, onAccepted: () => void): Promise<Draft> {
  const form = new FormData();
  form.append("kind", kind);
  form.append("request_id", requestId(kind, photos));
  photos.forEach((photo, i) => form.append("page", photo, `page${i + 1}.jpg`));

  let started: Answer | null = null;
  for (const [i, waitMs] of UPLOAD_WAITS_MS.entries()) {
    onProgress({ step: "uploading", retrying: i > 0 });
    started = await ask("/api/vision", { method: "POST", body: form }, waitMs, "upload");
    if (started) break;
  }
  if (!started) throw silence();
  const job = started.body?.id;
  if (started.status !== 202 || !job) throw refusal(started);
  onAccepted();

  let step: Step = "reading";
  onProgress({ step, retrying: false });
  const limit = Date.now() + READ_LIMIT_MS;
  for (let misses = 0; ;) {
    await pause(POLL_MS, signal);
    const answer = await ask(`/api/vision/${job}`, { cache: "no-store" }, POLL_WAIT_MS, "extract");
    // Too many polls only means asking again a little later. The job itself goes on.
    if (!answer || answer.status === 429) {
      if (++misses >= POLL_MISSES) throw silence();
      onProgress({ step, retrying: true });
      continue;
    }
    misses = 0;
    if (answer.status !== 200) throw refusal(answer);
    if (answer.body?.state === "done") {
      unanswered = null;
      const draft = draftFromRead(kind, answer.body.document as DocumentTypes[DocumentKind]);
      const nothing = draft.rows.length === 0 && Object.values(draft.fields).every((f) => !f.value && !f.source);
      if (nothing) throw new ReadError("nothing_found");
      return draft;
    }
    // Checked after asking, so a phone that was locked meanwhile still gets a finished reading.
    if (Date.now() > limit) throw new ReadError("no_reply");
    if (answer.body?.state === "almost") step = "almost";
    onProgress({ step, retrying: false });
  }
}
