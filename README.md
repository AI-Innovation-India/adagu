# Adagu

Adagu is a Tamil-first mobile web app for people who have pledged gold. You photograph a Tamil Nadu pawn ticket or a finance-company gold loan letter, check what was read, and see:

- the interest owed today and the total to pay
- the redemption deadline, or the date the next interest slab starts
- how much you save by paying before that date

Answers are spoken in Tamil. It is being built for the Sarvam Year-End Hackathon, December 2026, and is not finished.

## Test data

**Every document in this repository is synthetic test data.** The shops, lenders, people, addresses, phone numbers and licence numbers are fictional.

## Privacy

Tickets and photos are saved only in the phone's own browser storage. To be read, a photo goes through the app's server to Sarvam AI. For the Tamil voice, only our own sentence with its amounts and dates is sent, never a name or a ticket number. The server keeps nothing and logs no field values or images.

## Setup

Needs Node 22 or later.

```sh
npm install
git config core.hooksPath .githooks   # turns on the pre-push privacy check
cp .env.example .env.local            # then fill in your own key
npm test
npm run dev                           # the app, on http://localhost:3000
npm run build && npm run check:bundle # fails if a key could reach the browser
npm run eval:vision                   # calls Sarvam's API and uses credits
```

The privacy check also needs two files of your own, `private/banned_words.txt` and `private/denylist.txt`. `private/` is never committed.
