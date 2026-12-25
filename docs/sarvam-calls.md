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
| Word the explanation (kept, not called by the app) | `POST /v2/chat/completions` with `json_schema` | `sarvam-105b` | `lib/sarvam/chat.ts` | [Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions) |
| Read the explanation aloud (public voice) | `POST /text-to-speech` | `bulbul:v4-flash`, speaker `thenmozhi_ta_customer` | `lib/sarvam/tts.ts` | [Convert text to speech](https://docs.sarvam.ai/api-reference/text-to-speech/convert), [Best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices) |
| Read the explanation aloud (tried first when set) | `POST /text-to-speech` | Sarvam's latest TTS model (ID from env) | `lib/sarvam/tts.ts` | |

Choices made here:

- `language` is `ta-IN` for every document, because the app does not know the language before reading.
- Front and back of a ticket are sent as two files in one job, which Extract reads together.
- Extract returns a page and a box for each value but not its text, so the schema asks for a `source_text` with every field.
- Table rows in the Extract schema use plain columns. With an object per cell, Extract found the rows but returned empty values.
- The chat call repeats the field descriptions in the prompt, because the model followed the schema's shape but not its descriptions.
- The app sends photos at most 1700 px on the longest side. [photo-size.md](photo-size.md) shows why.
- The app reads as a job. `POST /api/vision` submits to Extract and replies at once with Sarvam's job ID, signed. The phone asks `GET /api/vision/{id}` every 2 seconds. Sarvam holds the job, so any server process can answer any poll, and our server keeps nothing.
- Each submission sends an `Idempotency-Key` made from the phone's request ID, the document type and the photos ([Extract configuration](https://docs.sarvam.ai/doc-ai/extract/configuration), [API reference](https://docs.sarvam.ai/api-reference/doc-ai/job/extract)). Tested on 25 December 2026: the same key sent twice at once, again during the reading and again after it gave the same job each time. The docs do not say how long a key is remembered.
- Submissions to Extract, calls to text to speech and chat calls from `/api/explain` are counted against a daily cap (`lib/app/daily_cap.ts`). Status and results calls are not counted.
- A finished reading cannot be deleted. Checked on 25 December 2026: in the [public API spec](https://docs.sarvam.ai/openapi/apis.json) a document job has only status, results and download link, all `GET`. [Data retention](https://docs.sarvam.ai/doc-ai/resources/data-retention) is 45 days, and only enterprise customers can ask for less.
- Extract fills in whichever type it is asked for. L1 read as a pawn ticket came back almost complete, with one flat rate of 24%, and T5 read as a letter gave one table row with no day limit. `lib/app/wrong_type.ts` notices this, and `confirmDraft` refuses the reading. Both results are in `tests/fixtures/wrong_type_extract.json`.
- "Almost done" is shown once `usage.pages_processed` in the job status is above 0.
- Status is polled every 2 seconds in the evaluation script too, so measured times can be up to 2 seconds above the real job time.
- The app shows and speaks only our own Tamil templates. `/api/explain` and its checks are kept but no screen calls them. The route accepts only the exact JSON that `explainBody` makes, and each try counts against `DAILY_CHAT_CAP`. There, the model writes placeholders, never values. `checkSentences` in `lib/rules/explanation.ts` checks its text. After two rejected or failed tries, our own template is used.
- Amounts and dates are sent to the voice as Tamil words made by `lib/rules/tamil_numbers.ts`, with `enable_preprocessing` off. How "₹1,24,471.23" or "9/1/2027" is read aloud is then fixed by tested code, not left to the speech model. The screen still shows digits.
- If `SARVAM_TTS_MODEL` is set, that model is tried first. If it fails or takes over 10 seconds, or the variable is empty, the public model is used. The log says only `preview` or `public`.
