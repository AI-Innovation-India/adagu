/** The voice agent's answer, after the caller has said yes to the read-back. */
import { agentTool } from "../../../../lib/app/agent_tool";
import { agentQuote } from "../../../../lib/rules/agent_quote";

export const POST = agentTool("agent_quote", (body, today) => agentQuote(body, today).answer);
