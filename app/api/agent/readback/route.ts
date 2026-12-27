/** The voice agent's read-back: the four details in our own words, for the caller to confirm. */
import { agentTool } from "../../../../lib/app/agent_tool";
import { agentReadBack } from "../../../../lib/rules/agent_quote";

export const POST = agentTool("agent_readback", agentReadBack);
