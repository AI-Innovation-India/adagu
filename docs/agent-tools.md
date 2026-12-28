# The voice agent's prompt and tools

The agent runs in the Sarvam dashboard, so a change here does nothing until it is pasted there, tested in Chat and committed. The prompt is [agent-prompt.txt](agent-prompt.txt).

Both tools send a JSON body by POST with `Authorization: Bearer` and the saved secret. Both reply `{"answer": "..."}`, which the agent speaks word for word. The checks are in [lib/rules/agent_quote.ts](../lib/rules/agent_quote.ts).

- `read_back`: `https://adagu.vercel.app/api/agent/readback`
- `get_quote`: `https://adagu.vercel.app/api/agent/quote`

| Field | Type | Required | Limits |
| --- | --- | --- | --- |
| `principal` | number | yes | whole rupees, 1,000 to 1,00,00,000 |
| `pawn_date` | text | yes | YYYY-MM-DD, from 2000-01-01 to today |
| `rate` | number | yes | 0.1 to 5 a month, or 1 to 60 a year |
| `rate_period` | text | yes | `month` or `year` |
| `months_ahead` | number | no, 0 if missing | whole number, 0 to 12 |

A value outside these limits gets a sentence that asks for it again, and no figure.
