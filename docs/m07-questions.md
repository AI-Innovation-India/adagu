# Test questions, typed and spoken

Made with `npm run ask:check` on 2026-12-26. Synthetic documents only, as of 25 December 2026. Each question went through the app's own `/api/ask`, and the spoken ones through `/api/listen` first.

**Right answers: typed 20 of 20, spoken 19 of 20.** Median time: 0.3 s to hear a question, 0.8 s to answer it.

The spoken questions are not a person's voice. They were made with `bulbul:v4-flash` (`thenmozhi_ta_customer`), with pink noise added, as WebM/Opus at 32 kbit/s. A real voice on a real phone may be heard less well.

"Wording" says who wrote the sentence: Sarvam-105B if its text passed our checks, or ours. "Rule" means our code chose the answer and the model was not asked. Amounts and dates are always filled in by code. Law rows are shown word for word from `data/laws.json`.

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
| Typed | as above | ஏலத்தில் விற்கப்படும் வரை நகையை மீட்கலாம். அந்தக் காலம் முடிந்த பிறகும், நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(2)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `act-11-2` | law row | yes |
| Spoken | கடைசி தேதி முடிஞ்சு போச்சே, இப்பவும் என் நகையை மீட்க முடியுமா? | ஏலத்தில் விற்கப்படும் வரை நகையை மீட்கலாம். அந்தக் காலம் முடிந்த பிறகும், நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(2)) அடகு வைத்த நாளிலிருந்து ஒரு வருடத்துக்குள்ளும், கூடுதலாக ஏழு நாள் சலுகைக் காலத்துக்குள்ளும் பொருளை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(1)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `act-11-2`, `act-11-1` | law row | **no** |

## 5. ஏலம் விடுறதுக்கு முன்னாடி எனக்கு தகவல் சொல்லுவாங்களா?

*Will they tell me before they auction it?* On T3.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | ஏலத்துக்கு முன் பதிவுத் தபாலில் உங்களுக்குத் தகவல் தர வேண்டும். ஏலத்துக்கு முன், விற்பனைத் தேதிக்குக் குறைந்தது 45 நாட்களுக்கு முன்பே, ஏலம் நடத்துபவர் ஒப்புகையுடன் கூடிய பதிவுத் தபாலில் உங்களுக்கு அறிவிப்பு அனுப்ப வேண்டும். (Tamil Nadu Pawnbrokers Rules, 1943, Rule 12(7)(v)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `rule-12-7-v` | law row | yes |
| Spoken | ஏலம் விடுறதுக்கு முன்னாடி எனக்கு தகவல் சொல்லுவாங்களாம். | ஏலத்துக்கு முன் பதிவுத் தபாலில் உங்களுக்குத் தகவல் தர வேண்டும். ஏலத்துக்கு முன், விற்பனைத் தேதிக்குக் குறைந்தது 45 நாட்களுக்கு முன்பே, ஏலம் நடத்துபவர் ஒப்புகையுடன் கூடிய பதிவுத் தபாலில் உங்களுக்கு அறிவிப்பு அனுப்ப வேண்டும். (Tamil Nadu Pawnbrokers Rules, 1943, Rule 12(7)(v)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `rule-12-7-v` | law row | yes |

## 6. வட்டி எப்போ ஏறும்? அதுக்கு முன்னாடி கட்டினா எவ்வளவு மிச்சம்?

*When does the interest go up? How much do I save by paying before that?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | 31 டிசம்பர் 2026 முதல் அதிக வட்டி விகிதம் வரும்: ஆண்டுக்கு 20%. 30 டிசம்பர் 2026-க்குள் கட்டினால், ₹1,249.31 மிச்சமாகும். | `HIGHER_RATE_FROM`, `SAVING` | rule, ours | yes |
| Spoken | வட்டி எப்போ ஏறும்? அதுக்கு முன்னாடி கட்டினா எவ்வளவு மிச்சம்? | 31 டிசம்பர் 2026 முதல் அதிக வட்டி விகிதம் வரும்: ஆண்டுக்கு 20%. 30 டிசம்பர் 2026-க்குள் கட்டினால், ₹1,249.31 மிச்சமாகும். | `HIGHER_RATE_FROM`, `SAVING` | rule, ours | yes |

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

## 13. இந்த லோனுக்கு இன்னைக்கு மொத்தம் எவ்வளவு கட்டணும்?

*How much in all must I pay on this loan today?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது ₹1,24,471.23. | `TOTAL` | Sarvam-105B | yes |
| Spoken | இந்த லோனுக்கு இன்னைக்கு மொத்தம் எவ்வளவு கட்டணும்? | அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது ₹1,24,471.23. | `TOTAL` | ours | yes |

## 14. வட்டி மட்டும் கட்டினா போதுமா, இல்ல முழுசா கட்டணுமா?

*Is it enough to pay only the interest, or must I pay in full?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | 30 டிசம்பர் 2026-க்குள் வட்டியை மட்டும் கட்டினாலே போதும்; வட்டி விகிதம் ஆண்டுக்கு 16% என்றே இருக்கும். அதற்குப் பிறகு கட்டினால் ஆண்டுக்கு 20%. இன்று வட்டி மட்டும் ₹4,471.23; நகையை மீட்க முழுத் தொகை ₹1,24,471.23. | `INTEREST_ONLY`, `INTEREST_OR_TOTAL` | rule, ours | yes |
| Spoken | வட்டி மட்டும் கட்டினா போதுமா, இல்லை முழுசா கட்டணுமா? | 30 டிசம்பர் 2026-க்குள் வட்டியை மட்டும் கட்டினாலே போதும்; வட்டி விகிதம் ஆண்டுக்கு 16% என்றே இருக்கும். அதற்குப் பிறகு கட்டினால் ஆண்டுக்கு 20%. இன்று வட்டி மட்டும் ₹4,471.23; நகையை மீட்க முழுத் தொகை ₹1,24,471.23. | `INTEREST_ONLY`, `INTEREST_OR_TOTAL` | rule, ours | yes |

## 15. இந்த மாச வட்டி எவ்வளவு?

*How much is this month's interest?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இந்த மாத வட்டி, 1 டிசம்பர் 2026 முதல் இன்று வரை, ₹1,262.47. இதே விகிதத்தில் 30 நாட்கள் ஆனால் ₹1,578.08. | `MONTH_INTEREST` | rule, ours | yes |
| Spoken | இந்த மாச வட்டி எவ்வளவு? | இந்த மாத வட்டி, 1 டிசம்பர் 2026 முதல் இன்று வரை, ₹1,262.47. இதே விகிதத்தில் 30 நாட்கள் ஆனால் ₹1,578.08. | `MONTH_INTEREST` | rule, ours | yes |

## 16. அடுத்த மாசம் கட்டினா எவ்வளவு ஆகும்?

*How much will it be if I pay next month?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | இப்போதைய வட்டி விகிதம் 30 டிசம்பர் 2026 வரை மாறாது. 25 ஜனவரி 2027 அன்று கட்டினால் ஆண்டுக்கு 20% விகிதத்தில் வட்டி ₹7,627.40, மொத்தம் ₹1,27,627.40. | `NEXT_MONTH` | rule, ours | yes |
| Spoken | அடுத்த மாசம் கட்டினா எவ்வளவு ஆகும்? | இப்போதைய வட்டி விகிதம் 30 டிசம்பர் 2026 வரை மாறாது. 25 ஜனவரி 2027 அன்று கட்டினால் ஆண்டுக்கு 20% விகிதத்தில் வட்டி ₹7,627.40, மொத்தம் ₹1,27,627.40. | `NEXT_MONTH` | rule, ours | yes |

## 17. தங்கம் விலை குறைஞ்சா என்ன ஆகும்?

*What happens if the gold price falls?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | தங்க விலை குறைந்தால் என்ன என்று உங்கள் கடிதம் சொல்கிறது: கடன் காலம் முடியும் முன்பே பணத்தைத் திருப்பிக் கேட்கலாம் (“The lender may recall the loan earlier if the value of the gold falls below the margin required”). | `GOLD_PRICE_CLAUSE` | rule, ours | yes |
| Spoken | தங்கம் விலை குறைஞ்சா என்ன ஆகும்? | தங்க விலை குறைந்தால் என்ன என்று உங்கள் கடிதம் சொல்கிறது: கடன் காலம் முடியும் முன்பே பணத்தைத் திருப்பிக் கேட்கலாம் (“The lender may recall the loan earlier if the value of the gold falls below the margin required”). | `GOLD_PRICE_CLAUSE` | rule, ours | yes |

## 18. இந்தக் கடன் எப்போ முடியும்?

*When does this loan end?* On L1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | கடன் காலம் முடியும் தேதி 1 அக்டோபர் 2027. | `MATURITY` | ours | yes |
| Spoken | இந்த கடன் எப்போ முடியும்? | நீங்கள் கடன் வாங்கிய தேதி 1 அக்டோபர் 2026. கடன் காலம் முடியும் தேதி 1 அக்டோபர் 2027. | `LOAN_DATE`, `MATURITY` | Sarvam-105B | yes |

## 19. முதல் மாச வட்டியை கடை முன்கூட்டியே பிடிச்சுக்கலாமா?

*Can the shop take the first month's interest in advance?* On T1.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | கடன் தொகையிலிருந்து முன்கூட்டியே வட்டியைக் கடை பிடிக்கக் கூடாது. சீட்டில் எழுதிய முழுக் கடன் தொகையையும் கடை உங்களுக்குத் தர வேண்டும். முன்கூட்டிய வட்டி உட்பட எதையும் பிடித்தம் செய்யக் கூடாது. (Tamil Nadu Pawnbrokers Act, 1943, s.7(2)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `act-7-2` | rule, law row | yes |
| Spoken | முதல் மாத வட்டியை கடை முன்கூட்டியே பிடிச்சுக்கலாமா? | கடன் தொகையிலிருந்து முன்கூட்டியே வட்டியைக் கடை பிடிக்கக் கூடாது. சீட்டில் எழுதிய முழுக் கடன் தொகையையும் கடை உங்களுக்குத் தர வேண்டும். முன்கூட்டிய வட்டி உட்பட எதையும் பிடித்தம் செய்யக் கூடாது. (Tamil Nadu Pawnbrokers Act, 1943, s.7(2)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `act-7-2` | rule, law row | yes |

## 20. இன்னும் ஒரு மாசம் கழிச்சு கட்டலாமா? எவ்வளவு வட்டி கூடும்?

*Can I pay a month later? How much more interest is there?* On T2.

| | Question received | Answer | Chosen | Wording | Right |
| --- | --- | --- | --- | --- | --- |
| Typed | as above | மாதத்துக்கு ₹327.95 வட்டி கூடும். 9 ஜனவரி 2027-க்குள் கட்டுங்கள்; அதன் பிறகு கடை நகையை ஏலம் விடலாம். அடகு வைத்த பொருளை, விதிகளின்படி நடத்தப்படும் பொது ஏலத்தில் மட்டுமே கடை விற்க முடியும். (Tamil Nadu Pawnbrokers Act, 1943, s.12(1)) அடகு வைத்த நாளிலிருந்து ஒரு வருடத்துக்குள்ளும், கூடுதலாக ஏழு நாள் சலுகைக் காலத்துக்குள்ளும் பொருளை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(1)) அந்தக் காலம் முடிந்த பிறகும், நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(2)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `PER_30_DAYS`, `PAY_BY_DEADLINE`, `act-12-1`, `act-11-1`, `act-11-2` | Sarvam-105B | yes |
| Spoken | இன்னும் 1 மாதம் கழிச்சு கட்டலாமா? எவ்வளவு வட்டி கூடும்? | மாதத்துக்கு ₹327.95 வட்டி கூடும். 9 ஜனவரி 2027-க்குள் கட்டுங்கள்; அதன் பிறகு கடை நகையை ஏலம் விடலாம். அடகு வைத்த பொருளை, விதிகளின்படி நடத்தப்படும் பொது ஏலத்தில் மட்டுமே கடை விற்க முடியும். (Tamil Nadu Pawnbrokers Act, 1943, s.12(1)) அடகு வைத்த நாளிலிருந்து ஒரு வருடத்துக்குள்ளும், கூடுதலாக ஏழு நாள் சலுகைக் காலத்துக்குள்ளும் பொருளை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(1)) அந்தக் காலம் முடிந்த பிறகும், நகை ஏலத்தில் விற்கப்படும் வரை நீங்கள் அதை மீட்கலாம். (Tamil Nadu Pawnbrokers Act, 1943, s.11(2)) இது தகவல் மட்டுமே; சட்ட ஆலோசனை அல்ல. | `PER_30_DAYS`, `PAY_BY_DEADLINE`, `act-12-1`, `act-11-1`, `act-11-2` | Sarvam-105B | yes |
