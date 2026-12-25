/**
 * Reads one document with Sarvam Extract. The images exist only for this request. When it
 * carries a request ID, the fields stay in memory for 10 minutes so that a retry is not paid for
 * twice (lib/app/recent_reads.ts). Nothing is written to storage, and logs hold only the step, status and error code of a failure.
 */
import { gate, withBody } from "../../../lib/app/live";
import { once, readingKey } from "../../../lib/app/recent_reads";
import type { DocumentKind } from "../../../lib/documents/schemas";
import { SarvamError } from "../../../lib/sarvam/client";
import { readDocument, type Page } from "../../../lib/sarvam/vision";

export const maxDuration = 120;
const MAX_BYTES = 4_000_000; // Vercel refuses request bodies above 4.5 MB

const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

function imageType(bytes: Uint8Array): Page["type"] | null {
  const starts = (...magic: number[]) => magic.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  return starts(0x89, 0x50, 0x4e, 0x47) ? "image/png" : null;
}

export async function POST(request: Request): Promise<Response> {
  const refused = gate(request, "vision");
  if (refused) return refused;
  const body = await withBody(request, MAX_BYTES + 10_000);
  if (!body) return reply({ error: "too_large" }, 413);
  const form = await body.formData().catch(() => null);
  const kind = form?.get("kind");
  const files = form?.getAll("page").filter((f) => f instanceof File) ?? [];
  const maxPages = kind === "pawn_ticket" ? 2 : 1;
  if ((kind !== "pawn_ticket" && kind !== "gold_loan_letter") || files.length < 1 || files.length > maxPages) {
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
    const read = async () => {
      const { document, seconds } = await readDocument(kind as DocumentKind, pages, "extract");
      return { document, seconds };
    };
    const id = form?.get("request_id");
    const { result, shared } = typeof id === "string" && /^[0-9a-f]{32}$/.test(id)
      ? once(readingKey(id, kind, pages.map((p) => p.bytes)), read)
      : { result: read(), shared: false };
    return reply(await result, 200, { "X-Reading": shared ? "shared" : "new" });
  } catch (error) {
    console.error("vision:", error instanceof SarvamError ? error.message : "unexpected error");
    return reply({ error: "read_failed" }, 502);
  }
}
