/** Server only. What every route checks before it may spend Sarvam credits. */
import { mark } from "./trace_log";

/** The emergency switch: DEMO_ONLY=true turns off every live Sarvam call. */
export const isDemoOnly = () => process.env.DEMO_ONLY?.trim().toLowerCase() === "true";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
/**
 * Live calls one visitor may make in any 60 seconds. A reading is one upload, up to three if it
 * is sent again, and about 8 polls, which cost nothing. Phones on one mobile network can share an address.
 * agent_quote and agent_readback are called from Sarvam's addresses, so all talks share their limits.
 */
export const PER_MINUTE = { vision: 6, poll: 120, speak: 10, explain: 5, listen: 10, ask: 10, translate: 6, fault_counts: 10, voice_load: 30, agent_session: 3, agent_quote: 30, agent_readback: 30 } as const;
/** Reports of a failed step. A phone on a bad day sends a few. */
export const PER_HOUR = { fault: 20 } as const;
export type LiveRoute = keyof typeof PER_MINUTE | keyof typeof PER_HOUR;
const limitOf = (route: LiveRoute): [most: number, within: number] =>
  route === "fault" ? [PER_HOUR[route], HOUR_MS] : [PER_MINUTE[route], MINUTE_MS];

/**
 * Recent calls, in this server process's memory only, and never logged. Vercel can run several
 * processes and start new ones, each with its own count, so this slows down one busy visitor.
 * It is not a cap on what the key can spend.
 */
const recent = new Map<string, number[]>();
const MOST_VISITORS = 5_000;

/** Vercel sets these headers itself, so a visitor cannot choose the value. One IPv6 home counts as one visitor. */
function visitor(request: Request): string {
  const address = (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip"))?.split(",")[0]!.trim() || "local";
  return address.includes(":") && !address.includes(".") ? address.split(":").slice(0, 4).join(":") : address;
}

const refuse = (error: string, status: number, headers: Record<string, string> = {}) =>
  Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** A refusal to send back, or null when the call may go on. Counts the call. */
export const gate = (request: Request, route: LiveRoute, now = Date.now()): Response | null =>
  isDemoOnly() ? refuse("demo_only", 503) : slowDown(request, route, now);

/** The per-visitor limit alone, for a route that never calls Sarvam. */
export function slowDown(request: Request, route: LiveRoute, now = Date.now()): Response | null {
  const key = `${route} ${visitor(request)}`;
  const [most, within] = limitOf(route);
  const calls = (recent.get(key) ?? []).filter((at) => at > now - within);
  if (calls.length >= most) {
    mark({ rate_limit: true });
    return refuse("too_many", 429, { "Retry-After": String(Math.ceil((calls[0]! + within - now) / 1000)) });
  }
  recent.delete(key); // so the map stays in order of last use
  recent.set(key, [...calls, now]);
  if (recent.size > MOST_VISITORS) recent.delete(recent.keys().next().value!);
  return null;
}

/** The request with its body read, or null as soon as the body passes the limit, whatever its headers claim. */
export async function withBody(request: Request, maxBytes: number): Promise<Response | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  return new Response(Buffer.concat(parts), { headers: { "Content-Type": request.headers.get("content-type") ?? "" } });
}
