/**
 * Server only. The job ID the phone holds: Sarvam's own job ID, signed.
 *
 * Everything a poll needs is in it, so any server process can answer any poll, and nothing is
 * kept on our server. The signature stops anyone from asking about jobs we did not hand them.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { DocumentKind } from "../documents/schemas";

export const TOKEN_MS = 60 * 60_000;
const KINDS: Record<string, DocumentKind> = { p: "pawn_ticket", g: "gold_loan_letter" };

function sign(text: string): Buffer {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set");
  return createHmac("sha256", key).update(`adagu job ${text}`).digest();
}

export function jobToken(kind: DocumentKind, jobId: string, now = Date.now()): string {
  const text = `${kind === "pawn_ticket" ? "p" : "g"}.${(now + TOKEN_MS).toString(36)}.${jobId}`;
  return `${text}.${sign(text).toString("base64url")}`;
}

/** Null for anything we did not sign, or signed over an hour ago. */
export function readToken(token: string, now = Date.now()): { kind: DocumentKind; jobId: string } | null {
  const match = /^(([pg])\.([0-9a-z]{1,12})\.([\w-]{1,80}))\.([\w-]{43})$/.exec(token);
  if (!match) return null;
  const [, text, kind, until, jobId, given] = match as unknown as string[];
  const signature = Buffer.from(given!, "base64url");
  const wanted = sign(text!);
  if (signature.length !== wanted.length || !timingSafeEqual(signature, wanted) || parseInt(until!, 36) < now) return null;
  return { kind: KINDS[kind!]!, jobId: jobId! };
}

/**
 * Sent to Sarvam as the Idempotency-Key: the same key gets the same job back, never a second one.
 * Made from the photos too, because Sarvam refuses a key that comes back with a different request.
 */
export function submissionKey(requestId: string, kind: DocumentKind, pages: Uint8Array[]): string {
  const hash = createHash("sha256").update(`${requestId} ${kind}`);
  for (const page of pages) hash.update(` ${page.byteLength} `).update(page);
  return hash.digest("hex");
}
