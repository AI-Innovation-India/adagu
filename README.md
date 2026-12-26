# Adagu

**Live app: https://adagu.vercel.app** (press "Try a sample" to see it without a ticket of your own)

Adagu is a Tamil-first mobile web app for people who have pledged gold. You photograph a Tamil Nadu pawn ticket or a finance-company gold loan letter, check what was read, and see:

- the interest owed today and the total to pay
- the redemption deadline, or the date the next interest slab starts
- how much you save by paying before that date
- how the interest compares with a rate you were quoted elsewhere

Answers are spoken in Tamil, and can also be shown and spoken in Hindi, Telugu and Kannada. It is being built for the Sarvam Year-End Hackathon, December 2026, and is not finished.

## Test data

**Every document in this repository is synthetic test data.** The shops, lenders, people, addresses, phone numbers and licence numbers are fictional.

## Privacy

Tickets and photos are saved only in the phone's own browser storage. To be read, a photo goes through the app's server to Sarvam AI. For the Tamil voice, only our own sentence with its amounts and dates is sent, never a name or a ticket number. If you ask a question, your recording, the question and the confirmed amounts, dates and terms are sent to Sarvam AI, again without the name or ticket number. Sarvam's speech-to-text pages do not say how long recordings are kept. Our server stores no ticket data and logs no field values or images. Sarvam AI [keeps documents and results for 45 days by default](https://docs.sarvam.ai/doc-ai/resources/data-retention), and its public API has no way to delete a finished reading sooner. The scan screen says this before the photo is taken, and that you can cover your name and address first.

If a result cannot be shown, the app shows a Recalculate button and adds one to a daily count. The phone sends only one of two fixed names, `result_error` or `result_missing`, and only the counts are kept. `GET /api/fault` shows the last 7 days. Each visitor can add about 5 an hour. That limit is per server process, and anyone can call the address, so treat the counts as a hint.

## Questions

On a result you can ask about that ticket, by voice (up to 20 seconds) or by typing. Saaras turns speech into text. Sarvam-105B then picks which of the ticket's computed facts and `data/laws.json` rows answer it, and words the facts around placeholders. Code fills in every amount and date, shows law rows word for word, and uses our own sentence if the model's wording fails a check. If nothing answers the question, the app says "this ticket doesn't tell me that". Gold prices, bank rates and advice are never answered. A question that names a relative ("அம்மாவோட சீட்டு") is answered about the open ticket and says so first. A relative's loan, a neighbour's or friend's ticket, and "my second ticket" are refused by code before the model is asked. [docs/m07-questions.md](docs/m07-questions.md) has twenty test questions with their answers.

A few questions are answered by rule (`lib/app/by_rule.ts`), without asking the model: interest taken in advance (s.7(2), pawn tickets only) and, on a letter, interest only or full amount, this month's interest, next month, what paying early saves, and a fall in the gold price. That last one quotes the letter's own clause, so the photo must include the terms at the bottom of the page. "This loan" and "loan" alone always mean the open document.

## Comparing a rate

On any result you can type a rate you were quoted elsewhere, per month or per year. `lib/rules/compare.ts` first shows what a month's interest would be from now on: a twelfth of a year's interest on the same principal, at the document's current rate and at the quoted one. A smaller line compares the interest so far. That is counted the way the document counts it: by the month on a ticket that charges by the month, by the day on a letter. It takes 0.1% to 60% a year, or the same per month, and shows no figure for anything else. No rate is suggested and no bank is named. The typed rate is not saved and does not leave the phone.

The comparison leaves out processing fees, valuation charges and the cost of moving the gold, and the screen says so. It also says that moving the loan now does not reduce interest already owed. It uses the letter's rate today, which may rise later.

A question such as "bank-la 9% na evvalavu?" is answered the same way by rule (`lib/app/compare_question.ts`), on the phone. A typed one is not sent anywhere. A spoken one goes to Saaras to become text, and if you press Listen, the answer's sentence, rate included, is sent to be spoken. If the question does not say per month or per year and the rate could be either, the app asks. With Telugu chosen, a comparison is in English, because the machine translation of one sentence said the opposite.

Sample L3 has one made-up rate, labelled as an example.

## Languages

- Documents are read in Tamil and English only. Questions are asked in Tamil. The app's own screens are in Tamil and English.
- On a result, the short summary and the answers to questions can also be shown and spoken in Hindi, Telugu and Kannada.
- **Those answers are machine translated and not reviewed by a native speaker.** The app says so under each one. We read them ourselves and reworded the English where a translation was clearly wrong, but that is not a native speaker's check, and some sentences still sound stiff.
- Law rows are for Tamil Nadu only. They are never translated: with another answer language, the Act or Rule is quoted in its original English with its source, and one line in the chosen language says so.

Every answer is built from 70 fixed English sentences with placeholders (`lib/rules/lines_en.ts`). Mayura translated them ahead of time, and the results are kept unedited in `data/translations.json`, so choosing a language makes no translation call, and no amount, name or question is ever sent to be translated. Code then fills in the figures. If a placeholder is missing, or a digit or an untranslated word has come in, the whole answer is shown in English and the reason is logged. That check cannot tell whether a translation is a good one. One Telugu sentence that passed it said the opposite of the English, so it is withheld.

Samples T1, T2 and L1 have a saved voice for the summary in each language. Other sample answers are shown in the language without one.

## Demo mode and limits

"Try a sample" opens the 8 synthetic documents with what Sarvam really returned for them, kept in `data/samples/demo/`. Every demo screen is labelled "DEMO / மாதிரி" at the top and uses 25 December 2026 as its date. A sample opens on its result; "See what was read" opens the check form. The figures are still worked out by the rules in `lib/rules/`.

- Samples T1 and L1 have four saved questions each, with the answers `/api/ask` gave and saved audio, labelled "Saved examples. Not live." Every sample also has a typed question box, labelled "Live", which counts against the same limits and daily caps. So does Listen on its answer. With `DEMO_ONLY=true` only the saved ones stay.
- `DEMO_ONLY=true` turns off every live Sarvam call. On Vercel, change it and redeploy.
- Each visitor can make 6 uploads, 10 voice requests, 10 recordings, 10 questions and 5 explanation requests a minute, and an upload can be up to 4 MB. The count is kept in each server process's memory, so it slows one visitor down but does not cap total spending.
- A daily cap does. Everyone together gets `DAILY_VISION_CAP` readings (60 if not set), `DAILY_VOICE_CAP` voice calls (200), `DAILY_CHAT_CAP` chat calls (100, one or two for each question) and `DAILY_LISTEN_CAP` recordings turned into text (100) a day, India time. After that the app points to the samples, which still work. The count is in Vercel's Runtime Cache, shared by all server processes and free on the Hobby plan. It can run slightly low when calls arrive at the same moment, or if Vercel drops the entry early, so the credit balance at Sarvam is the only hard limit.

## Setup

Needs Node 22 or later.

```sh
npm install
git config core.hooksPath .githooks   # turns on the pre-push privacy check
cp .env.example .env.local            # then fill in your own key
npm test
npm run dev                           # the app, on http://localhost:3000
npm run build && npm run check:bundle # fails if a key could reach the browser
npm run demo:files                    # remakes the demo files; uses credits and needs ffmpeg
npm run ask:check                     # asks the twenty test questions; uses credits and needs ffmpeg
npm run demo:translate                # translates only new or changed sentences; uses credits
npm run demo:voices                   # sample voices in Hindi, Telugu and Kannada; uses credits and needs ffmpeg
npm run demo:questions                # remakes the saved sample questions; uses credits and needs ffmpeg
npm run eval:vision                   # calls Sarvam's API and uses credits
npm run eval:vision -- --photos=DIR   # the same photos at another size; prints only
```

The privacy check also needs two files of your own, `private/banned_words.txt` and `private/denylist.txt`. `private/` is never committed.
