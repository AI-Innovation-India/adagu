# Adagu

**Live app: https://adagu.vercel.app**

**Demo video (90 s): https://youtu.be/KSmB4vz1qt8**

You photograph a Tamil Nadu pawn ticket or a gold loan letter, and check what Adagu read.
It shows the interest owed today, the total to pay, the date that matters next, and what you save by paying before it.
It answers questions in spoken Tamil, and shows and speaks its answers in Hindi, Telugu and Kannada too. They also come as text in Malayalam, Bengali, Marathi, Gujarati, Odia and Punjabi.

Built by one person for the Sarvam Year-End Hackathon, December 2026 (Track 3, Save More Money).

## Try it in 30 seconds

No ticket, sign-up or microphone needed. Use a phone if you can.

1. Open the [live app](https://adagu.vercel.app) and press **மாதிரியைப் பார் / Try a sample**.
2. Pick **Ponnoli Gold Finance Ltd**. On the sample's date, 25 December 2026, ₹4,471.23 interest is owed, and paying by 30 December saves ₹1,249.31.
3. Press **ஒலியில் கேளுங்கள்** (Listen), then **हिन्दी** to change the answer's language. The button at the top switches the screens to English.

Samples show what Sarvam really returned for our synthetic documents, saved earlier and labelled as a demo.

## What each Sarvam product does

| Product | Job | Code |
| --- | --- | --- |
| Document AI (Sarvam Vision) | Reads the photo into fields, each with the text it came from | [lib/sarvam/vision.ts](lib/sarvam/vision.ts) |
| Saaras | Turns a spoken question into text | [lib/sarvam/stt.ts](lib/sarvam/stt.ts) |
| Sarvam-105B | Picks which computed facts and law rows answer the question, and words the facts around placeholders | [lib/sarvam/chat.ts](lib/sarvam/chat.ts) |
| Bulbul | Speaks the answer | [lib/sarvam/tts.ts](lib/sarvam/tts.ts) |
| Mayura | Translated our fixed sentences, ahead of time. Translates a printed term when you ask | [lib/sarvam/translate.ts](lib/sarvam/translate.ts) |

**Answers are never translated live.** Every translated answer is built from 83 fixed sentences: 72 for results and questions, 11 for the rate comparison. A script had them translated ahead of time and saved them in [data/translations.json](data/translations.json). All of them are translated into nine languages. Of these, 23 translations failed our check or were wrong when we read them, so we put the English more simply and asked again. Two, both in Marathi, are still wrong, and an answer that needs one of them is in English. No amount, date or name is sent for these answers. Code puts the exact figures in afterwards.

**One thing is translated live, when you press for it.** Under the interest rule printed on a ticket or letter, and the letter's clause on not paying, "Translate this term" sends that one sentence to Mayura. Code checks that every number is still there and that no other script came in. If the check fails, only the printed sentence is shown.

Endpoints, models and the docs page for each are in [docs/sarvam-calls.md](docs/sarvam-calls.md).

## Where the figures come from

Every interest amount, total, day count and deadline is worked out by TypeScript in [lib/rules/](lib/rules/), from the details you confirmed. Money is whole paise, never floating point. The project has 949 automated tests; 128 of them test only these rules, including an answer key for all eight sample documents.

Sarvam Vision does read the numbers printed on the paper, which is why you check them before anything is calculated. After that, no model produces a number. A language model can write a wrong figure that looks right, and here that could cost someone their jewels. Sarvam-105B writes placeholders, code fills them in, and wording that fails a check is replaced by our own sentence.

## Talk to Adagu (Voice Agents)

The home page can also open a spoken conversation in Tamil with a [Sarvam voice agent](https://docs.sarvam.ai/voice-agents/deploy/sdks/web), for someone who does not have the ticket at hand.

1. **The agent listens.** It asks for the loan amount, the pawn date, the rate, and whether that is per month or per year.
2. **It reads all four back.** The sentence comes from our server (`/api/agent/readback`), and the agent is told to speak it as it is.
3. **The caller confirms.** The agent is told to wait for a yes. A wrong detail is corrected and read back again.
4. **Code computes every figure.** The agent calls `/api/agent/quote`, where [lib/rules/agent_quote.ts](lib/rules/agent_quote.ts) works out the interest and the total: simple interest by the day, 365 days to a year. The model does no arithmetic. The answer repeats the four details before the figures.

It is only an estimate, and the agent says so, because a shop may count by the month or add charges. Scanning the ticket gives the full answer. Our Sarvam key stays on the server, a talk is at most 3 minutes, all visitors together get 20 minutes a day, and the button is shown only when the agent's settings are in place.

If the caller asks "and if I don't pay for 2 months?", the agent asks how many months if that was not said, reads it back with the other details, and calls the same tool with `months_ahead` (0 to 12). The answer gives today's interest and total, then the interest and total after those months, then the extra. If that day is more than a year after the pawn date, it also warns that the jewel may go to auction and says to check the last date on the paper. The later day is worked out by the same code that answers this question for a scanned ticket. The agent's prompt and tool fields are in [docs/agent-tools.md](docs/agent-tools.md).

Number words such as ஒன்றரை (1.5) and அரை (0.5) come from one table, [lib/rules/number_words.ts](lib/rules/number_words.ts), shared with the questions about a ticket or letter.

Tested on 27 December 2026, with made-up loans. Each figure was also worked out by hand, and every one matched.

| Test | Loan | Interest | Total |
| --- | --- | --- | --- |
| Chat | ₹50,000, 10 March 2026, 12% a year | ₹4,800.00 | ₹54,800.00 |
| Chat | ₹25,000, 5 January 2026, 1.5% a month | ₹4,389.04 | ₹29,389.04 |
| Chat, ₹40,000 corrected at the read-back | ₹75,000, 10 March 2026, 12% a year | ₹7,200.00 | ₹82,200.00 |
| Real call from a phone, 1 min 53 s | ₹30,000, 1 April 2026, 2% a month | ₹5,326.03 | ₹35,326.03 |

- **Read-back:** in all four, the agent spoke our read-back and our answer word for word. An earlier version let the model word the read-back, and once it said 5,000 for 50,000. That is why our code now writes it.
- **Cost:** the phone call used 7 Sarvam credits, about what a 2-minute call costs. The three chats used none.
- **Limit:** all visitors together get 20 minutes a day (`AGENT_DAILY_MINUTES`). Each talk counts as 3 minutes when it starts, so that is 6 talks.
- **Paying later:** tested in Sarvam Chat on agent v3 on 28 December 2026, asking about 2 and 12 months on a made-up loan (₹40,000, 1 June 2026, 1.5% a month). The figures match the rules engine: ₹1,223.01 extra after 2 months and ₹7,200.00 extra after 12. The 12-month answer also gave the auction warning, because that day is more than a year after the pawn date; the 2-month answer rightly did not. Live voice call on 28 December 2026, agent v3, same loan: the read-back said இரண்டு மாசம், and the 2-month answer was ₹5,365.48 interest and ₹45,365.48 total, which matched. The app's 3-minute limit ended the call while the agent was still speaking that answer.
- **3-minute cut-off:** seen working on that live call. It ended by itself, and Sarvam logged 2 min 58 s, because our timer starts just before the call connects. It can stop the agent mid-sentence, so the app now shows "30 seconds left" on screen half a minute before, and says when the time is up. That notice was checked with a pretend connection and a shortened clock, not yet on a live call.

## The law it shows

Information, not legal advice. These rows appear on pawn tickets only, from [data/laws.json](data/laws.json). A gold loan letter shows only its own terms, and a bank or finance company loan shows none of them (see [below](#bank-and-finance-company-loans)). "Act" is the Tamil Nadu Pawnbrokers Act, 1943, and "Rules" the Tamil Nadu Pawnbrokers Rules, 1943. Each Act link opens the row that holds the official India Code PDF address.

| Source | In plain words |
| --- | --- |
| [Act, s.6(1)](data/laws.json#L5), PDF page 33 | The shop cannot charge more interest than the rate the Government fixed. |
| [Act, s.6(2)](data/laws.json#L19), PDF page 9 | The shop may take only the extra charges the rules allow. |
| [Act, s.6(3)](data/laws.json#L33), PDF page 10 | The shop cannot ask for anything beyond the interest and the allowed charges. |
| [Act, s.7(1)](data/laws.json#L47), PDF page 39 | The ticket must be in English and in the local language. |
| [Act, s.7(2)](data/laws.json#L61), PDF page 39 | The shop cannot take interest in advance out of your loan. |
| [Act, s.11(1)](data/laws.json#L75), PDF page 17 | You have one year and seven more days to redeem it. |
| [Act, s.11(2)](data/laws.json#L89), PDF page 17 | You can still redeem it until it is sold at auction. |
| [Act, s.12(1)](data/laws.json#L103), PDF page 18 | The shop can sell the jewel only at a public auction. |
| [Act, s.12(4)](data/laws.json#L117), PDF page 40 | If it sells for more than you owe, the shop must pay you the surplus. |
| [Rules, Rule 12(14)](https://indiankanoon.org/doc/102296815/) | The shop must tell you the surplus amount by registered post. |
| [Rules, Rule 12(7)(v)](https://indiankanoon.org/doc/102296815/) | They must tell you by registered post before the auction. |
| [Rules, Rule 12(15)](https://indiankanoon.org/doc/102296815/) | The jewel cannot be auctioned below a minimum price. |
| [Act, s.21, first proviso](data/laws.json#L173), PDF page 25 | No interest for the time the shop did not give you the ticket or receipt. |

### Bank and finance company loans

The Pawnbrokers Act deadline and auction rules are for a pawnbroker's ticket. If a paper scanned as a pawn ticket is really a loan from a bank or finance company, Adagu shows no redemption deadline, no auction rule and no law row for it. In their place it says: "This is a bank or finance company loan. The last date and rules are in your loan agreement." The interest, the total and what you save by paying earlier are still worked out.

Code decides this in [lib/rules/lender.ts](lib/rules/lender.ts), from the details you confirmed. A bank's name (such as "Bank" or வங்கி) is enough. A name with "Finance" or "Fincorp" counts only if there is no pawnbroker's licence number and no pawn words (அடகு, "pawn ticket", "pawnbroker") in the lines Adagu read. Everything else scanned as a pawn ticket is treated as one, and so is any name that itself says "pawn" or அடகு.

## Privacy

- **The photo** goes through our server to Sarvam AI, which [keeps documents and results for 45 days by default](https://docs.sarvam.ai/doc-ai/resources/data-retention). The app says so before the photo is taken, and that you can cover your name and address.
- **Cover personal details:** after you pick a photo, you can drag black boxes over a name, address, phone number, signature or anything else, then move or resize them, or press Skip. The boxes are painted into the photo on your phone, so the covered parts never reach our server or Sarvam. If you cover the amount, date or rate by mistake, the app asks about it and lets you change the photo.
- **ID, phone and account numbers:** our server replaces numbers that look like Aadhaar, PAN, phone or bank account numbers with •••• in the text Sarvam read, before it goes to your phone ([lib/rules/mask.ts](lib/rules/mask.ts)). The loan's own numbers, such as the ticket number, stay. Sarvam has still seen the photo, so cover such a number if you don't want it sent. Names and addresses are not masked.
- **A question** goes to Sarvam as text, or as a recording if you speak it, with the ticket's confirmed amounts, dates and terms. We do not send the name or ticket number with it. If you say a name aloud, it is in the recording. Sarvam's speech-to-text pages do not say how long recordings are kept.
- **If you talk to Adagu**, your voice goes straight from the browser to Sarvam. The amount, date and rate you say come to our server to be worked out, and are not stored or logged there. The recording and transcript are kept in Adagu's Sarvam account and deleted after 15 days, and the app says so above the button. That is the account's own setting in the Sarvam dashboard: Settings → Workspace → Data policy → Voice Agents. It was changed from 24 months on 28 December 2026, so talks before that day keep the 24-month term.
- **For the voice**, only the sentence to be spoken is sent, with no name or ticket number.
- **Our server stores no photos, tickets or questions.** It keeps each spoken answer, which has amounts and dates but no name, for 10 minutes so it can be sent again if a download stalls. Saved tickets stay in the phone's browser.
- **Logs:** We log timings and error codes per step to fix bugs; we never log document contents, questions or audio.

Every document, person and shop in this repository is fictional.

## Limits

- Tested on synthetic documents only. No real customer has used it yet.
- Documents are read in Tamil and English only. Questions are asked in Tamil.
- Answers in Hindi, Telugu and Kannada are machine translated and not reviewed by a native speaker.
- So are those in Malayalam, Bengali, Marathi, Gujarati, Odia and Punjabi. They are text only, except the summary of sample L1, and a few Marathi answers are in English because two translations are set aside.
- A printed term translated on request is a machine translation too. The check covers its numbers and letters, not its meaning.
- A pawn ticket's auction clause is not read, so only its interest rule can be translated.
- Only three samples (T1, T2 and L1) have a saved voice in those languages, and only for the summary.
- The law rows are for Tamil Nadu only.
- A pawn shop with "Finance" in its name is taken for a finance company, with no deadline or law rows, if neither a licence number nor a pawn word was read. Only the lines behind the details are checked, not the whole paper, so a heading alone may be missed. A bank form whose name could not be read is treated as a pawn ticket, so type the bank's name before you confirm.
- "Talk to Adagu" does not ask who the lender is, so its auction warning can also be given for a bank loan.
- Adagu does not show the legal cap on interest. It uses the rate printed on the document.
- The rate comparison leaves out fees and the cost of moving the gold.
- Live readings, questions and voice have a daily limit. The samples keep working after it is reached.

More detail: [how it behaves](docs/how-it-works.md), [twenty test questions and their answers](docs/m07-questions.md).

## Setup

Needs Node 22 or later.

```sh
npm install
cp .env.example .env.local   # then fill in SARVAM_API_KEY
npm test
npm run dev                  # http://localhost:3000
```

| Variable | Needed? |
| --- | --- |
| `SARVAM_API_KEY` | For live readings, questions and voice. The samples open without it. |
| `SARVAM_TTS_MODEL`, `SARVAM_TTS_VOICE` | Optional. Leave empty to use Bulbul. |
| `DEMO_ONLY` | Optional. `true` turns off every live Sarvam call. |
| `SARVAM_AGENT_API_KEY`, `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_AGENT_ID` | For the talk button, which is hidden without them. Voice agents have an API key of their own. |
| `AGENT_TOOL_TOKEN` | For the voice agent's two tools. Without it every call to `/api/agent/readback` and `/api/agent/quote` is refused. |
| `AGENT_DAILY_MINUTES` | Optional. Minutes of talk a day for everyone together: 20 if empty. Each talk counts as 3. |
| `DAILY_VISION_CAP`, `DAILY_VOICE_CAP`, `DAILY_CHAT_CAP`, `DAILY_LISTEN_CAP`, `DAILY_TRANSLATE_CAP` | Optional daily limits: 60, 200, 100, 100 and 50 if empty. |

Before pushing, run `git config core.hooksPath .githooks`. It turns on the privacy check, which needs your own `private/banned_words.txt` and `private/denylist.txt`.
