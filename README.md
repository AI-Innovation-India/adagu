# Adagu

**Live app: https://adagu.vercel.app** (press "Try a sample" to see it without a ticket of your own)

Adagu is a Tamil-first mobile web app for people who have pledged gold. You photograph a Tamil Nadu pawn ticket or a finance-company gold loan letter, check what was read, and see:

- the interest owed today and the total to pay
- the redemption deadline, or the date the next interest slab starts
- how much you save by paying before that date

Answers are spoken in Tamil. It is being built for the Sarvam Year-End Hackathon, December 2026, and is not finished.

## Test data

**Every document in this repository is synthetic test data.** The shops, lenders, people, addresses, phone numbers and licence numbers are fictional.

## Privacy

Tickets and photos are saved only in the phone's own browser storage. To be read, a photo goes through the app's server to Sarvam AI. For the Tamil voice, only our own sentence with its amounts and dates is sent, never a name or a ticket number. If you ask a question, your recording, the question and the confirmed amounts, dates and terms are sent to Sarvam AI, again without the name or ticket number. Sarvam's speech-to-text pages do not say how long recordings are kept. Our server stores no ticket data and logs no field values or images. Sarvam AI [keeps documents and results for 45 days by default](https://docs.sarvam.ai/doc-ai/resources/data-retention), and its public API has no way to delete a finished reading sooner. The scan screen says this before the photo is taken, and that you can cover your name and address first.

If a result cannot be shown, the app shows a Recalculate button and adds one to a daily count. The phone sends only one of two fixed names, `result_error` or `result_missing`, and only the counts are kept. `GET /api/fault` shows the last 7 days. Each visitor can add about 5 an hour. That limit is per server process, and anyone can call the address, so treat the counts as a hint.

## Questions

On a result you can ask about that ticket, by voice (up to 20 seconds) or by typing. Saaras turns speech into text. Sarvam-105B then picks which of the ticket's computed facts and `data/laws.json` rows answer it, and words the facts around placeholders. Code fills in every amount and date, shows law rows word for word, and uses our own sentence if the model's wording fails a check. If nothing answers the question, the app says "this ticket doesn't tell me that". Gold prices, bank rates and advice are never answered. A question that names a relative ("அம்மாவோட சீட்டு") is answered about the open ticket and says so first. A relative's loan, a neighbour's or friend's ticket, and "my second ticket" are refused by code before the model is asked. [docs/m07-questions.md](docs/m07-questions.md) has twelve test questions with their answers.

## Demo mode and limits

"Try a sample" opens the 8 synthetic documents with what Sarvam really returned for them, kept in `data/samples/demo/`. Every demo screen is labelled "DEMO / மாதிரி" and uses 25 December 2026 as its date. The figures are still worked out by the rules in `lib/rules/`.

- Samples T1 and L1 each have three saved questions with the answers Sarvam gave and saved audio, labelled "Saved examples. Not live." Every sample also has a typed question box, labelled "Live", which counts against the same limits and daily caps. So does Listen on its answer. With `DEMO_ONLY=true` only the saved ones stay.
- `DEMO_ONLY=true` turns off every live Sarvam call. On Vercel, change it and redeploy.
- Each visitor can make 6 uploads, 10 voice requests, 6 recordings, 6 questions and 5 explanation requests a minute, and an upload can be up to 4 MB. The count is kept in each server process's memory, so it slows one visitor down but does not cap total spending.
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
npm run ask:check                     # asks the twelve test questions; uses credits and needs ffmpeg
npm run demo:questions                # remakes the saved sample questions; uses credits and needs ffmpeg
npm run eval:vision                   # calls Sarvam's API and uses credits
npm run eval:vision -- --photos=DIR   # the same photos at another size; prints only
```

The privacy check also needs two files of your own, `private/banned_words.txt` and `private/denylist.txt`. `private/` is never committed.
