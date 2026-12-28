# How Adagu behaves, in detail

The [README](../README.md) is the short version. This page keeps the rules behind it.

## Questions

On a result you can ask about that ticket, by voice (up to 20 seconds) or by typing. Saaras turns speech into text. Sarvam-105B then picks which of the ticket's computed facts and `data/laws.json` rows answer it, and words the facts around placeholders. Code fills in every amount and date, shows law rows word for word, and uses our own sentence if the model's wording fails a check. If nothing answers the question, the app says "this ticket doesn't tell me that". Gold prices, bank rates and advice are never answered. A question that names a relative ("அம்மாவோட சீட்டு") is answered about the open ticket and says so first. A relative's loan, a neighbour's or friend's ticket, and "my second ticket" are refused by code before the model is asked. [docs/m07-questions.md](m07-questions.md) has twenty test questions with their answers.

A few questions are answered by rule (`lib/app/by_rule.ts`), without asking the model: interest taken in advance (s.7(2), pawn tickets only) and, on a letter, interest only or full amount, this month's interest, next month, what paying early saves, and a fall in the gold price. That last one quotes the letter's own clause, so the photo must include the terms at the bottom of the page. "This loan" and "loan" alone always mean the open document.

## Comparing a rate

On any result you can type a rate you were quoted elsewhere, per month or per year. `lib/rules/compare.ts` first shows what a month's interest would be from now on: a twelfth of a year's interest on the same principal, at the document's current rate and at the quoted one. A smaller line compares the interest so far. That is counted the way the document counts it: by the month on a ticket that charges by the month, by the day on a letter. It takes 0.1% to 60% a year, or the same per month, and shows no figure for anything else. No rate is suggested and no bank is named. The typed rate is not saved and does not leave the phone.

The comparison leaves out processing fees, valuation charges and the cost of moving the gold, and the screen says so. It also says that moving the loan now does not reduce interest already owed. It uses the letter's rate today, which may rise later.

"If I pay this week", "next month" or "on 15 January", and "I can't pay for 2 months, what happens?" are also answered by rule, on the phone (`lib/app/later_question.ts` finds the days, `lib/rules/later.ts` works out the amounts). The answer gives the amount on that day, the amount on the last day before the interest goes up, and each new rate on the way. Which days a letter's higher rate covers comes only from the letter's own sentence (`slabBasisOf` in `lib/rules/letter.ts`). Whole period: every day from the loan date is at the rate of the slab it is paid in. New days only: each day is at the rate of the slab it falls in, so nothing jumps and no saving is shown. If the sentence says neither, or both, or was never read, no amount for a later day is shown anywhere, only that the rule is not clear and to ask the lender. Today's amount is still shown then, at one rate for every day, and the screen says so. The server gets only which of the three it is, not the sentence. "This week" means up to Sunday, "this month" its last day, and "next year" its first and last day; the answer always names the date. If it is about not paying, a letter's answer also gives the end of the loan period and the letter's own term on not paying, or says that it has none. A ticket's gives the last date to redeem and the law on auctions and their notice. Unclear days, part payments and anything else go to the model as before.

A question such as "bank-la 9% na evvalavu?" is answered the same way by rule (`lib/app/compare_question.ts`), on the phone. A typed one is not sent anywhere. A spoken one goes to Saaras to become text, and if you press Listen, the answer's sentence, rate included, is sent to be spoken. If the question does not say per month or per year and the rate could be either, the app asks. These answers are translated in the same way as the others.

Sample L3 has one made-up rate, labelled as an example.

## Languages

- Documents are read in Tamil and English only. Questions are asked in Tamil. The app's own screens are in Tamil and English.
- On a result, the short summary and the answers to questions can also be shown and spoken in Hindi, Telugu and Kannada. In Malayalam, Bengali, Marathi, Gujarati, Odia and Punjabi they are text only, except sample L1's summary.
- **Those answers are machine translated and not reviewed by a native speaker.** The app says so under each one. We read them ourselves and reworded the English where a translation was clearly wrong, but that is not a native speaker's check, and some sentences still sound stiff.
- Law rows are for Tamil Nadu only. They are never translated: with another answer language, the Act or Rule is quoted in its original English with its source, and one line in the chosen language says so.

Every answer is built from 83 fixed English sentences with placeholders (`lib/rules/lines_en.ts`). Mayura translated them ahead of time, and the results are kept unedited in `data/translations.json`, so choosing a language makes no translation call, and no amount, name or question is sent to be translated. Code then fills in the figures. If a placeholder is missing, or a digit or an untranslated word has come in, the whole answer is shown in English and the reason is logged. That check cannot tell whether a translation is a good one. One Telugu sentence that passed it said the opposite of the English, and was translated again from other words. After reading them all for meaning, 22 translations were set aside as misleading, and one more that failed the check. The English was put more simply and sent again, and 21 of the 23 now read right. Two are still set aside, both in Marathi: a last date that has passed, and paying the difference if the gold price falls. An answer that needs one of them is in English.

The interest rule printed on a ticket or letter, and a letter's clause on not paying, are shown in their own words with a button that translates them live (`app/api/translate`). Only that sentence is sent. `lib/rules/term.ts` checks that it has exactly the same numbers as the original, in any script's digits, and only the letters of the chosen language. If not, only the printed sentence stays on the screen. The check cannot tell whether the meaning is right, so the result is marked as machine translated.

Samples T1, T2 and L1 have a saved voice for the summary in each language. Other sample answers are shown in the language without one.

## Demo mode and limits

"Try a sample" opens the 8 synthetic documents with what Sarvam really returned for them, kept in `data/samples/demo/`. Every demo screen is labelled "DEMO / மாதிரி" at the top and uses 25 December 2026 as its date. A sample opens on its result; "See what was read" opens the check form. The figures are still worked out by the rules in `lib/rules/`.

- Samples T1 and L1 have four saved questions each, with the answers `/api/ask` gave and saved audio, labelled "Saved examples. Not live." Every sample also has a typed question box, labelled "Live", which counts against the same limits and daily caps. So does Listen on its answer. With `DEMO_ONLY=true` only the saved ones stay.
- `DEMO_ONLY=true` turns off every live Sarvam call. On Vercel, change it and redeploy.
- Each visitor can make 6 uploads, 10 voice requests, 10 recordings, 10 questions and 5 explanation requests a minute, and an upload can be up to 4 MB. The count is kept in each server process's memory, so it slows one visitor down but does not cap total spending.
- A daily cap does. Everyone together gets `DAILY_VISION_CAP` readings (60 if not set), `DAILY_VOICE_CAP` voice calls (200), `DAILY_CHAT_CAP` chat calls (100, one or two for each question), `DAILY_LISTEN_CAP` recordings turned into text (100) `DAILY_TRANSLATE_CAP` printed terms translated (50) and `AGENT_DAILY_MINUTES` minutes with the voice agent (20) a day, India time. After that the app points to the samples, which still work. The count is in Vercel's Runtime Cache, shared by all server processes and free on the Hobby plan. It can run slightly low when calls arrive at the same moment, or if Vercel drops the entry early, so the credit balance at Sarvam is the only hard limit.

## Tracing a failure

Each scan, question or press of Listen gets a random trace ID of six characters, such as `a1b2c3`. It is shown in small text under an error. A spoken question keeps one ID from the microphone to the spoken answer.

- **Server logs** have one JSON line per step: `trace`, `route`, `step`, `ms`, `sarvam` (its HTTP status), `error`, `cause`, `fallback`, `cap`, `rate_limit`, `repeat` and `version` (the commit). `step: "request"` is the whole request. A phone's own report has `route: "fault"`.
- Every value is a number, a yes or no, or a word from a fixed list in `lib/app/trace_log.ts`. Anything else is written as "other". `tests/trace.test.tsx` runs every sample through the routes and fails if a line holds a field from the answer key, Tamil text or an address.
- **Voice downloads:** the phone fetches the whole clip before playing it, gives up after 15 seconds and asks once more. The server keeps each clip for 10 minutes, found by a hash of its text (`lib/app/voice_clips.ts`), so the second request gets the same clip and Sarvam is not called again. `repeat: true` in a log line marks that. The phone reports each download to `/api/voice_load`, and its line has `step: "download"`, `ms`, `outcome` (`loaded`, `timed_out`, `no_connection` or `refused`) and `attempt` (1 or 2).
- **The phone** reports a failed step to `/api/fault` with only its trace ID, step, error code and version. `GET /api/fault` shows how many of each code came in on each of the last 7 days. Each visitor can add 20 an hour in each server process, and anyone can call the address, so treat the counts as a hint.
- **`?debug=1`** after any address lists the last 10 steps with their time and status. The list is only in memory. It goes when the page is reloaded.

To follow one ID in Vercel: open the `adagu` project, then Logs, and search for the ID.

If a result cannot be shown, the app shows a Recalculate button, and the report has the code `result_error` or `result_missing`.

## Scripts

`npm test`, `npm run typecheck`, `npm run build` and `npm run check:bundle` are free. `check:bundle` fails if a key could reach the browser. These call Sarvam and use credits; the ones that make or send audio also need ffmpeg:

| Command | What it does |
| --- | --- |
| `npm run demo:files` | remakes the sample files |
| `npm run demo:questions` | remakes the saved sample questions |
| `npm run demo:translate` | translates only new or changed sentences |
| `npm run demo:voices` | makes the sample voices in the translated languages |
| `npm run ask:check` | asks the twenty test questions |
| `npm run eval:vision` | scores the reading of the sample photos |
| `npm run eval:vision -- --photos=DIR` | the same for photos at another size; prints only |
