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
| Turn a spoken question into text | `POST /speech-to-text`, `mode` `transcribe`, `language_code` `ta-IN` | `saaras:v4` | `lib/sarvam/stt.ts` | [Speech to text](https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe), [REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api) (read 26 December 2026) |
| Answer a question about a ticket | `POST /v2/chat/completions` with `json_schema` | `sarvam-105b` | `lib/sarvam/chat.ts` | [Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions) |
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
- Submissions to Extract, calls to text to speech, speech to text, and chat calls from `/api/explain` and `/api/ask` are counted against a daily cap (`lib/app/daily_cap.ts`). Status and results calls are not counted.
- A finished reading cannot be deleted. Checked on 25 December 2026: in the [public API spec](https://docs.sarvam.ai/openapi/apis.json) a document job has only status, results and download link, all `GET`. [Data retention](https://docs.sarvam.ai/doc-ai/resources/data-retention) is 45 days, and only enterprise customers can ask for less.
- Extract fills in whichever type it is asked for. L1 read as a pawn ticket came back almost complete, with one flat rate of 24%, and T5 read as a letter gave one table row with no day limit. `lib/app/wrong_type.ts` notices this, and `confirmDraft` refuses the reading. Both results are in `tests/fixtures/wrong_type_extract.json`.
- "Almost done" is shown once `usage.pages_processed` in the job status is above 0.
- Status is polled every 2 seconds in the evaluation script too, so measured times can be up to 2 seconds above the real job time.
- The app shows and speaks only our own Tamil templates. `/api/explain` and its checks are kept but no screen calls them. The route accepts only the exact JSON that `explainBody` makes, and each try counts against `DAILY_CHAT_CAP`. There, the model writes placeholders, never values. `checkSentences` in `lib/rules/explanation.ts` checks its text. After two rejected or failed tries, our own template is used.
- Amounts and dates are sent to the voice as Tamil words made by `lib/rules/tamil_numbers.ts`, with `enable_preprocessing` off. How "₹1,24,471.23" or "9/1/2027" is read aloud is then fixed by tested code, not left to the speech model. The screen still shows digits.
- If `SARVAM_TTS_MODEL` is set, that model is tried first. If it fails or takes over 10 seconds, or the variable is empty, the public model is used. The log says only `preview` or `public`.
- The speech-to-text REST call takes up to 30 seconds of audio. The phone stops recording at 20. The docs give no file size limit and do not say whether audio is kept; our own limit is 1 MB. `keyterms` holds a few words from pawn tickets, to help the model hear them.
- `/api/ask` gets the question and the confirmed amounts, dates and terms, without the name or ticket number. The server works out the facts again with `lib/rules/`, so the model only ever sees figures we computed.
- For a question, the reply schema has numbered slots (`fact_1`, `law_1`) in place of lists. With lists, the model often repeated itself until the reply was cut off. It must also restate the question in English first, because its choices were often wrong when it skipped that.
- Whose ticket a question is about is decided by code (`lib/app/whose.ts`) before the model is asked. A relative's ticket or jewel means the open one. A relative's loan, a neighbour's or friend's ticket, or "another" or "second" ticket is refused. In a test the model once answered "my brother's loan" with this ticket's total. When the question only says "loan", the model is told that it means this document.
- A letter's schema also asks for the loan period and for the sentence about a fall in the gold price. Checked on 26 December 2026 with the photos of L1, L2 and L3 and the full pages of L1 and L2: all five periods were right, both clauses were found, and none was invented for the photos, which cut the terms off. Sample L1 shows the whole page. The clause's words are not sent with a question, only that there is one.
