/** The phone's side of a talk with the voice agent. The microphone opens only after a tap. */
import { AGENT_MINUTES, AGENT_NOTICE_SECONDS } from "./agent_limits";
import type { Fault } from "./fault";

export type TalkProblem = Extract<Fault, "mic_blocked" | "mic_failed" | "too_many" | "daily_cap" | "live_off" | "agent_failed">;
export class TalkError extends Error { constructor(readonly problem: TalkProblem) { super(problem); } }
export type TalkState = "listening" | "speaking";
export interface Talk { stop: () => void }

/** The SDK puts our server's reply in its error message. */
export function problemOf(error: unknown): TalkProblem {
  if (error instanceof TalkError) return error.problem;
  const said = error instanceof Error ? error.message : "";
  return (["daily_cap", "too_many"] as const).find((code) => said.includes(code)) ?? (said.includes("demo_only") ? "live_off" : "agent_failed");
}

/** Asked for first, so that a refused microphone never opens a paid session. */
async function microphone(): Promise<void> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
  } catch (error) {
    throw new TalkError(error instanceof DOMException && error.name === "NotAllowedError" ? "mic_blocked" : "mic_failed");
  }
}

export interface TalkEvents {
  onState: (state: TalkState) => void;
  /** Our time limit is close. */
  onNearEnd: () => void;
  /** Called once after the talk did start, however it ends. `timeUp` only if our time limit ended it. */
  onEnd: (timeUp: boolean) => void;
}

/** Rejects with a TalkError if the talk cannot start. */
export async function startTalk(trace: string, { onState, onNearEnd, onEnd }: TalkEvents, cancelled: () => boolean): Promise<Talk> {
  await microphone();
  try {
    const { AgentState, BrowserAudioInterface, ConversationAgent, InteractionType } = await import("@sarvam/voice-agents-sdk/browser");
    if (cancelled()) return { stop: () => {} };
    let ended = false;
    let started = false;
    const agent = new ConversationAgent({
      apiKey: "", baseUrl: "/api/agent/session/", customHeaders: { "x-trace": trace }, platform: "browser",
      audioInterface: new BrowserAudioInterface(16_000),
      // Our server fills in the real IDs.
      config: {
        org_id: "-", workspace_id: "-", app_id: "-", user_identifier_type: "custom", user_identifier: `web-${trace}`,
        interaction_type: InteractionType.CALL, input_sample_rate: 16_000, output_sample_rate: 22_050,
      },
      stateCallback: (state) => {
        if (ended) return;
        if (state === AgentState.LISTENING) onState("listening");
        if (state === AgentState.SPEAKING) onState("speaking");
      },
    });
    const finish = (timeUp: boolean) => {
      if (ended) return;
      ended = true;
      clearTimeout(notice);
      clearTimeout(limit);
      agent.stop().catch(() => {});
      if (started) onEnd(timeUp);
    };
    const stop = () => finish(false);
    const notice = setTimeout(onNearEnd, (AGENT_MINUTES * 60 - AGENT_NOTICE_SECONDS) * 1000);
    const limit = setTimeout(() => finish(true), AGENT_MINUTES * 60_000);
    try {
      await agent.start();
      if (!cancelled() && !(await agent.waitForConnect(15))) throw new TalkError("agent_failed");
    } catch (error) {
      stop();
      throw error;
    }
    if (cancelled()) { stop(); return { stop }; }
    started = true;
    void agent.waitForDisconnect().then(stop);
    return { stop };
  } catch (error) {
    throw new TalkError(problemOf(error));
  }
}
