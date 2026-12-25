# Sarvam calls

Base URL `https://api.sarvam.ai`, header `api-subscription-key`. Docs read on 25 December 2026.

| Used for | Endpoint | Model | Code | Docs |
| --- | --- | --- | --- | --- |
| Read fields (main path) | `POST /doc-ai/v1/job/extract` | `sarvam-vision-v1` | `lib/sarvam/vision.ts` | [Extract](https://docs.sarvam.ai/doc-ai/extract/configuration) |
| Job status | `GET /doc-ai/v1/job/{job_id}/status` | | `lib/sarvam/vision.ts` | [Extract fields guide](https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/how-to/extract) |
| Extract results | `GET /doc-ai/v1/job/{job_id}/results` | | `lib/sarvam/vision.ts` | [Response format](https://docs.sarvam.ai/doc-ai/extract/response-format) |
| Page to Markdown (fallback path) | `POST /doc-ai/v1/job/parse` | `sarvam-vision-v1` | `lib/sarvam/vision.ts` | [Parse guide](https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/how-to/parse) |
| Markdown download link | `GET /doc-ai/v1/job/{job_id}/download-url` | | `lib/sarvam/vision.ts` | [Parse guide](https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/how-to/parse) |
| Markdown to fields (fallback path) | `POST /v2/chat/completions` with `json_schema` | `sarvam-105b` | `lib/sarvam/chat.ts` | [Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions) |

Choices made here:

- `language` is `ta-IN` for every document, because the app does not know the language before reading.
- Front and back of a ticket are sent as two files in one job, which Extract reads together.
- Extract returns a page and a box for each value but not its text, so the schema asks for a `source_text` with every field.
- Table rows in the Extract schema use plain columns. With an object per cell, Extract found the rows but returned empty values.
- The chat call repeats the field descriptions in the prompt, because the model followed the schema's shape but not its descriptions.
- Status is polled every 2 seconds, so measured times can be up to 2 seconds above the real job time.
