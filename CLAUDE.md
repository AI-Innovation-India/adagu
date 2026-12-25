# Adagu: project rules

Follow these rules in every session.

Adagu is a Tamil-first mobile web app for the Sarvam Year-End Hackathon (Track 3, Save More Money), 25-30 Dec 2026. It is built by one person with 3-4 hours an evening.

## What Adagu does

A person photographs a Tamil Nadu pawn ticket or a finance-company gold loan letter. Adagu reads it with Sarvam Vision, shows every field with the text it came from, the person confirms, and then Adagu shows: interest owed today, total to pay, the redemption deadline (pawn tickets) or the date the next interest slab starts (gold loan letters), and how much they save by paying before that date. Answers are spoken in Tamil with Bulbul.

## Money and dates

1. Every rupee figure, day count and date on screen comes from tested TypeScript in `lib/rules/`. Never from a model. A model may word the Tamil explanation, but it receives the numbers already filled in and its output is checked: if any number in its text is not one we computed, show our template text instead.
2. Money is integer paise or a decimal library, never floats. Round to 2 decimals, half up, only at the end.
3. "Today" is an injectable as-of date. Tests use 2026-12-25 to match `answer_key.json`.
4. Never hard-code an interest cap or a bank rate. The app uses the rate printed on the document, as confirmed by the user.
5. Dates on Indian documents are dd/mm/yyyy. 02/01/2026 is 2 January.

## Law

6. Legal statements come only from `data/laws.json`. Each row has the Act or Rule, section number, a short plain wording, and a source URL. No row, no claim. The TN Pawnbrokers Act rows apply to pawn tickets only. For a finance-company gold loan letter, show no law rows, only the letter's own terms.
7. Every screen that shows a legal row says: "Information, not legal advice."

## Privacy

8. Real tickets, real letters and any real person's name, phone, address or account number never enter git, the demo, screenshots or logs. They live only in `private/` (gitignored). Raw Sarvam output for real documents is saved only under `private/`.
9. Only synthetic documents go in `data/samples/`, and only after their EXIF data is stripped.
10. API keys only in environment variables (`.env.local` locally, Vercel settings in production). The browser never sees a key. `.env.example` lists names only.
11. Before every push, the pre-push hook runs `scripts/check_private`. Never bypass it with `--no-verify`. If it blocks a push, stop and tell the user.

## Sarvam

12. Each Sarvam product has its own file in `lib/sarvam/` (`vision.ts`, `chat.ts` for Sarvam-105B, `tts.ts` for Bulbul, `stt.ts` for Saaras, `translate.ts` for Mayura) and is called through a route handler in `app/api/`. Read Sarvam's official docs before writing a call. Don't guess endpoint names, model names or parameters. Record each endpoint and model used in `docs/sarvam-calls.md` with the docs page it came from.
13. If a Sarvam call fails, show a clear error. Never show made-up data in its place, except demo mode, which is labelled as demo.

## Working

14. Work one milestone at a time. Don't start the next milestone until the user pastes it.
15. Commit with clear messages as you go. Push at the end of each milestone, after tests pass.
16. End every milestone with the report the user asks for. Report what you actually ran and saw. If something is guessed, untested or skipped, say so plainly.

## Sprint additions

17. COMMIT TIME: before the first commit of the sprint, run `date -u`. Do not commit anything dated before 2026-12-25 00:00 UTC (5:30 AM IST). Never change commit dates.
18. A private Sarvam TTS preview model is used. Its model ID comes only from the env var SARVAM_TTS_MODEL in .env.local. Never write its name, version or docs link in code, comments, docs, README, tests, logs or commit messages. In docs/sarvam-calls.md, list it as 'Sarvam's latest TTS model (ID from env)'. This is an exception to rule 12.
19. `scripts/check_private` includes a banned-words check: it reads banned words from `private/banned_words.txt` (gitignored, one per line) and blocks the push if any of them appear in tracked files or in the commit messages being pushed. The user puts the model name in that file themselves.
