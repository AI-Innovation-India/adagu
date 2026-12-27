/** Server only. Asks Sarvam for a single-use address that lets one browser talk to our voice agent. */
import { SarvamError } from "./client";

const RUNTIME = "https://apps.sarvam.ai/api/app-runtime";
/** Voice agents have keys of their own; the key for the other Sarvam products is refused there. */
const settings = () => {
  const [key, org, workspace, app] = ["SARVAM_AGENT_API_KEY", "SARVAM_ORG_ID", "SARVAM_WORKSPACE_ID", "SARVAM_AGENT_ID"].map((name) => process.env[name]?.trim());
  return key && org && workspace && app ? { key, org, workspace, app } : null;
};
export const agentReady = () => settings() !== null;

export interface AgentSession { url: string; reference_id: string }

export async function agentSession(timeoutMs: number): Promise<AgentSession> {
  const set = settings();
  if (!set) throw new SarvamError("agent", null, "SARVAM_API_KEY_not_set");
  const { key, org, workspace, app } = set;
  let response: Response;
  try {
    response = await fetch(`${RUNTIME}/orgs/${encodeURIComponent(org)}/workspaces/${encodeURIComponent(workspace)}/apps/${encodeURIComponent(app)}/url?interaction_type=call`, { headers: { "X-API-Key": key }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw new SarvamError("agent", null, error instanceof Error ? error.name : null);
  }
  if (!response.ok) throw new SarvamError("agent", response.status);
  const { url, reference_id } = ((await response.json().catch(() => null)) ?? {}) as Partial<Record<string, unknown>>;
  // The browser gets this address, so it must be Sarvam's and must not carry our key.
  if (typeof url !== "string" || typeof reference_id !== "string" || !/^wss:\/\/([a-z0-9-]+\.)*sarvam\.ai[:/]/.test(url) || url.includes(key) || url.includes(encodeURIComponent(key))) throw new SarvamError("agent", response.status, "invalid_json");
  return { url, reference_id };
}
