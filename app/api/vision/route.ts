/**
 * Starts reading one document with Sarvam Extract and replies with a job ID at once. The phone
 * then asks /api/vision/{id} until it is done. The images exist only for this request, nothing
 * is kept on our server, and logs hold only timings, statuses and error codes.
 */
import { allowToday, capReached } from "../../../lib/app/daily_cap";
import { gate, withBody } from "../../../lib/app/live";
import { jobToken, submissionKey } from "../../../lib/app/job_token";
import { mark, withTrace } from "../../../lib/app/trace_log";
import type { DocumentKind } from "../../../lib/documents/schemas";
import { causeOf, mayPass, SarvamError } from "../../../lib/sarvam/client";
import { startExtract, type Page } from "../../../lib/sarvam/vision";

export const maxDuration = 30; // mostly for a slow phone to finish sending
const WAIT_MS = 8_000; // Sarvam took 0.1 to 0.6 s to accept a job
const MAX_BYTES = 4_000_000; // Vercel refuses request bodies above 4.5 MB

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function imageType(bytes: Uint8Array): Page["type"] | null {
  const starts = (...magic: number[]) => magic.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  return starts(0x89, 0x50, 0x4e, 0x47) ? "image/png" : null;
}

export const POST = withTrace("vision", async (request: Request): Promise<Response> => {
  const refused = gate(request, "vision");
  if (refused) return refused;
  const body = await withBody(request, MAX_BYTES + 10_000);
  if (!body) return reply({ error: "too_large" }, 413);
  const form = await body.formData().catch(() => null);
  const kind = form?.get("kind");
  const files = form?.getAll("page").filter((f) => f instanceof File) ?? [];
  const requestId = form?.get("request_id");
  const maxPages = kind === "pawn_ticket" ? 2 : 1;
  if ((kind !== "pawn_ticket" && kind !== "gold_loan_letter") || files.length < 1 || files.length > maxPages
    || typeof requestId !== "string" || !/^[0-9a-f]{32}$/.test(requestId)) {
    return reply({ error: "bad_request" }, 400);
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_BYTES) return reply({ error: "too_large" }, 413);

  const pages: Page[] = [];
  for (const [i, file] of files.entries()) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = imageType(bytes);
    if (!type) return reply({ error: "not_an_image" }, 415);
    pages.push({ filename: `page${i + 1}.${type === "image/png" ? "png" : "jpg"}`, type, bytes });
  }
  try {
    // Extract only. A failure is reported, never covered by the other path or by made-up data.
    // Sarvam gives the first job back for a key it has seen, so a retry is not paid for twice.
    const key = submissionKey(requestId, kind as DocumentKind, pages.map((p) => p.bytes));
    if (!(await allowToday("vision", 1, key))) return capReached();
    const jobId = await startExtract(kind as DocumentKind, pages, { key, signal: AbortSignal.timeout(WAIT_MS) });
    return reply({ id: jobToken(kind as DocumentKind, jobId) }, 202);
  } catch (error) {
    mark({ cause: causeOf(error) });
    if (error instanceof SarvamError && error.status === 429) return reply({ error: "too_many" }, 429);
    return mayPass(error) ? reply({ error: "ask_again" }, 504) : reply({ error: "read_failed" }, 502);
  }
});
