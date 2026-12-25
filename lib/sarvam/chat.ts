import { SarvamError, sarvamFetch } from "./client";

export const CHAT_MODEL = "sarvam-105b";

interface ChatResponse {
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
}

/** Asks Sarvam-105B for JSON that follows a schema. */
export async function chatJson(options: {
  name: string;
  schema: Record<string, unknown>;
  system: string;
  user: string;
  /** Null turns thinking off, which is faster. */
  reasoning: "low" | null;
}): Promise<unknown> {
  const response = (await sarvamFetch("chat", "/v2/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.user },
      ],
      reasoning_effort: options.reasoning,
      temperature: 0,
      max_tokens: 6000,
      response_format: {
        type: "json_schema",
        json_schema: { name: options.name, strict: true, schema: options.schema },
      },
    }),
  })) as ChatResponse;
  const choice = response.choices?.[0];
  if (choice?.finish_reason === "length") throw new SarvamError("chat", 200, "reply_cut_off");
  try {
    return JSON.parse(choice?.message?.content ?? "");
  } catch {
    throw new SarvamError("chat", 200, "reply_not_json");
  }
}
