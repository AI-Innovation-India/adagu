/**
 * Reads one document with Sarvam Extract. Keeps nothing: the images and the fields exist only
 * for this request, and logs hold only the step, status and error code of a failure.
 */
import { gate, withBody } from "../../../lib/app/live";
import type { DocumentKind } from "../../../lib/documents/schemas";
import { SarvamError } from "../../../lib/sarvam/client";
import { readDocument, type Page } from "../../../lib/sarvam/vision";

export const maxDuration = 120;
const MAX_BYTES = 4_000_000; // Vercel refuses request bodies above 4.5 MB

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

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
    const { document, seconds } = await readDocument(kind as DocumentKind, pages, "extract");
    return reply({ document, seconds });
  } catch (error) {
    console.error("vision:", error instanceof SarvamError ? error.message : "unexpected error");
    return reply({ error: "read_failed" }, 502);
  }
}
