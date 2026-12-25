/** Says how one reading is going, and hands over the fields when it is done. Keeps nothing. */
import { readToken } from "../../../../lib/app/job_token";
import { gate } from "../../../../lib/app/live";
import { mayPass, SarvamError } from "../../../../lib/sarvam/client";
import { checkExtract } from "../../../../lib/sarvam/vision";

export const maxDuration = 15;
const WAIT_MS = 3_000; // for each call to Sarvam; the phone asks again anyway

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const refused = gate(request, "poll");
  if (refused) return refused;
  const job = readToken((await params).id);
  if (!job) return reply({ error: "read_failed" }, 404);
  try {
    return reply(await checkExtract(job.kind, job.jobId, () => AbortSignal.timeout(WAIT_MS)));
  } catch (error) {
    console.error("vision poll:", error instanceof SarvamError ? error.message : "unexpected error");
    return mayPass(error) ? reply({ error: "ask_again" }, 504) : reply({ error: "read_failed" }, 502);
  }
}
