/** Steps and error codes, shared by the phone and the server. Only these fixed words can be sent or logged, never a value. */
export const STEPS = ["request", "photo", "mic", "upload", "extract", "rules", "stt", "chat", "tts", "translate", "download", "store"] as const;
export type StepName = (typeof STEPS)[number];

/** What can go wrong on the phone. result_error: a screen crashed. result_missing: nothing appeared after Confirm. */
export const FAULTS = [
  "result_error", "result_missing", "photo_unreadable", "read_failed", "offline", "no_reply", "nothing_found", "too_many", "live_off",
  "daily_cap", "mic_blocked", "mic_failed", "nothing_heard", "listen_failed", "ask_failed", "voice_failed", "translate_failed", "storage_failed", "agent_failed",
] as const;
export type Fault = (typeof FAULTS)[number];

/** How one download of a voice clip ended. refused: the server answered with an error. */
export const LOADS = ["loaded", "timed_out", "no_connection", "refused"] as const;
export type Load = (typeof LOADS)[number];

/** Short enough to read out over the phone. */
export const TRACE = /^[0-9a-f]{6}$/;
export const VERSION = /^([0-9a-f]{7}|dev)$/;
export const newTrace = () => [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, "0")).join("");
