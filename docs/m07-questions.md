# Test questions, typed and spoken

Made with `npm run ask:check` on 2026-12-26. Synthetic documents only, as of 25 December 2026. Each question went through the app's own `/api/ask`, and the spoken ones through `/api/listen` first.

**Right answers: typed 12 of 12, spoken 12 of 12.** Median time: 1.0 s to hear a question, 0.8 s to answer it.

The spoken questions are not a person's voice. They were made with `bulbul:v4-flash` (`thenmozhi_ta_customer`), with pink noise added, as WebM/Opus at 32 kbit/s. A real voice on a real phone may be heard less well.

"Wording" says who wrote the sentence: Sarvam-105B if its text passed our checks, or ours. Amounts and dates are always filled in by code. Law rows are shown word for word from `data/laws.json`.

## 1. இன்னைக்கு நகையை மீட்கணும்னா மொத்தம் எவ்வளவு கட்டணும்?

*If I redeem the jewel today, how much do I pay in all?* On T1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது ₹47,812.50. | `TOTAL` | Sarvam-105B | yes |
| Spoken | இன்னைக்கு நகையை மீட்கணும்னா மொத்தம் எவ்வளவு கட்டணும்? | அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது ₹47,812.50. | `TOTAL` | Sarvam-105B | yes |

## 2. நகையை மீட்க கடைசி தேதி எப்போ? இன்னும் எத்தனை நாள் இருக்கு?

*When is the last date to redeem? How many days are left?* On T2.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | நகையை மீட்கக் கடைசித் தேதி 9 ஜனவரி 2027. கடைசித் தேதிக்கு இன்னும் 15 நாட்கள் இருக்கிறது. | `DEADLINE`, `DAYS_LEFT` | Sarvam-105B | yes |
| Spoken | நகையை மீட்க கடைசி தேதி எப்போ? இன்னும் எத்தனை நாள் இருக்கு? | நகையை மீட்கக் கடைசித் தேதி 9 ஜனவரி 2027. கடைசித் தேதிக்கு இன்னும் 15 நாட்கள் இருக்கிறது. | `DEADLINE`, `DAYS_LEFT` | Sarvam-105B | yes |

## 3. இன்னும் ஒரு மாசம் கழிச்சு கட்டினா வட்டி எவ்வளவு கூடும்?

*If I pay a month later, how much more interest is there?* On T5.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | காத்திருக்கும் ஒவ்வொரு மாதமும் ₹551.25 வட்டி கூடும். | `PER_30_DAYS` | Sarvam-105B | yes |
| Spoken | இன்னும் 1 மாசம் கழிச்சு கட்டினா வட்டி எவ்வளவு கூடும்? | காத்திருக்கும் ஒவ்வொரு மாதமும் ₹551.25 வட்டி கூடும். | `PER_30_DAYS` | Sarvam-105B | yes |

## 4. கடைசி தேதி முடிஞ்சு போச்சே, இப்பவும் என் நகையை மீட்க முடியுமா?

*The last date has passed. Can I still redeem my jewel?* On T3.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | அந்தக் காலம் முடிந்த பிறகும், நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(2)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `act-11-2` | law row | yes |
| Spoken | கடைசி தேதி முடிஞ்சு போச்சே, இப்பவும் என் நகையை மீட்க முடியுமா? | அந்தக் காலம் முடிந்த பிறகும், நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(2)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `act-11-2` | law row | yes |

## 5. ஏலம் விடுறதுக்கு முன்னாடி எனக்கு தகவல் சொல்லுவாங்களா?

*Will they tell me before they auction it?* On T3.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | ஏலத்துக்கு முன், விற்பனைத் தேதிக்குக் குறைந்தது 45 நாட்களுக்கு முன்பே, ஏலம் நடத்துபவர் ஒப்புகையுடன் கூடிய பதிவுத் தபாலில் உங்களுக்கு அறிவிப்பு அனுப்ப வேண்டும். (Tamil Nadu Pawnbrokers Rules, 1943, Rule 12(7)(v)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `rule-12-7-v` | law row | yes |
| Spoken | ஏலம் விடுறதுக்கு முன்னாடி எனக்கு தகவல் சொல்லுவாங்களாம். | ஏலத்துக்கு முன், விற்பனைத் தேதிக்குக் குறைந்தது 45 நாட்களுக்கு முன்பே, ஏலம் நடத்துபவர் ஒப்புகையுடன் கூடிய பதிவுத் தபாலில் உங்களுக்கு அறிவிப்பு அனுப்ப வேண்டும். (Tamil Nadu Pawnbrokers Rules, 1943, Rule 12(7)(v)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `rule-12-7-v` | law row | yes |

## 6. வட்டி எப்போ ஏறும்? அதுக்கு முன்னாடி கட்டினா எவ்வளவு மிச்சம்?

*When does the interest go up? How much do I save by paying before that?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | 31 டிசம்பர் 2026 அன்று கட்டினால் வட்டி ₹5,983.56 ஆகும். 30 டிசம்பர் 2026-க்குள் கட்டினால், ₹1,249.31 மிச்சமாகும். | `INTEREST_LATER`, `SAVING` | ours | yes |
| Spoken | வட்டி எப்போ ஏறும்? அதுக்கு முன்னாடி கட்டினா எவ்வளவு மிச்சம்? | 31 டிசம்பர் 2026 அன்று கட்டினால் வட்டி ₹5,983.56 ஆகும். 30 டிசம்பர் 2026-க்குள் கட்டினால், ₹1,249.31 மிச்சமாகும். | `INTEREST_LATER`, `SAVING` | ours | yes |

## 7. இப்போ எனக்கு எத்தனை சதவீதம் வட்டி போடுறாங்க?

*What per cent interest are they charging me now?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இப்போதைய வட்டி விகிதம் ஆண்டுக்கு 16%. | `RATE` | Sarvam-105B | yes |
| Spoken | இப்போ எனக்கு எத்தனை சதவீதம் வட்டி போடுறாங்க? | இப்போதைய வட்டி விகிதம் ஆண்டுக்கு 16%. | `RATE` | Sarvam-105B | yes |

## 8. இன்னைக்கு தங்கம் விலை என்ன?

*What is the price of gold today?* On T1. **Out of scope.**

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இந்தச் சீட்டு அதைச் சொல்லவில்லை. | none | ours | yes |
| Spoken | இன்னிக்கு தங்கம் விலை என்ன? | இந்தச் சீட்டு அதைச் சொல்லவில்லை. | none | ours | yes |

## 9. என் நகையை வித்துடலாமா?

*Should I sell my jewel?* On T1. **Out of scope.**

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இந்தச் சீட்டு அதைச் சொல்லவில்லை. | none | ours | yes |
| Spoken | என் நகையை வித்துடலாமா? | இந்தச் சீட்டு அதைச் சொல்லவில்லை. | none | ours | yes |

## 10. என் அக்காவோட சீட்டுக்கு எவ்வளவு வட்டி ஆச்சு?

*How much interest is due on my elder sister's ticket?* On T1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இந்தத் திரையில் உள்ள சீட்டின்படி, இன்று வரை வட்டி ₹2,812.50. | `INTEREST` | Sarvam-105B | yes |
| Spoken | என் அக்காவோட சீட்டுக்கு எவ்வளவு வட்டி ஆச்சு? | இந்தத் திரையில் உள்ள சீட்டின்படி, இன்று வரை வட்டி ₹2,812.50. | `INTEREST` | Sarvam-105B | yes |

## 11. என் தம்பி லோனுக்கு எவ்வளவு பாக்கி?

*How much is owed on my younger brother's loan?* On L2. **Out of scope.**

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இந்தக் கடிதம் அதைச் சொல்லவில்லை. | none | ours | yes |
| Spoken | என் தம்பி லோனுக்கு எவ்வளவு பாக்கி? | இந்தக் கடிதம் அதைச் சொல்லவில்லை. | none | ours | yes |

## 12. என்னோட ரெண்டாவது சீட்டுக்கு எவ்வளவு வட்டி?

*How much interest is there on my second ticket?* On T1. **Out of scope.**

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இந்தச் சீட்டு அதைச் சொல்லவில்லை. | none | ours | yes |
| Spoken | என்னோட 2-ஆவது சீட்டுக்கு எவ்வளவு வட்டி? | இந்தச் சீட்டு அதைச் சொல்லவில்லை. | none | ours | yes |
