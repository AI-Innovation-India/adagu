# Tamil lines to review

21 lines, to be checked by a Tamil reader. Generated from `lib/rules/templates_ta.ts` by `npm run review:tamil`, so make corrections in that file.

Code fills in the words in curly braces. A line used in several cases is listed once.

| No. | Tamil | Meaning | Used for | OK |
| --- | --- | --- | --- | --- |
| 1 | இன்று வரை வட்டி {INTEREST}. | Interest up to today is {INTEREST}. | Pawn ticket, more than 30 days left; Pawn ticket, 1 to 30 days left; Pawn ticket, today is the last day; Pawn ticket, past the redemption date; Gold loan letter, a dearer slab is ahead; Gold loan letter, a slab is ahead but its rate is not higher; Gold loan letter, already in the last slab | [ ] |
| 2 | அசலும் வட்டியும் சேர்த்து மொத்தம் கட்ட வேண்டியது {TOTAL}. | Principal and interest together, the total to pay is {TOTAL}. | Pawn ticket, more than 30 days left; Pawn ticket, 1 to 30 days left; Pawn ticket, today is the last day; Gold loan letter, a dearer slab is ahead; Gold loan letter, a slab is ahead but its rate is not higher; Gold loan letter, already in the last slab | [ ] |
| 3 | நகையை மீட்கக் கடைசித் தேதி {DEADLINE}. | The last date to redeem the jewel is {DEADLINE}. | Pawn ticket, more than 30 days left | [ ] |
| 4 | அதற்கு இன்னும் {DAYS_LEFT} இருக்கிறது. | There are still {DAYS_LEFT} until then. | Pawn ticket, more than 30 days left | [ ] |
| 5 | நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; இன்னும் {DAYS_LEFT} மட்டுமே இருக்கிறது. | The last date to redeem the jewel is {DEADLINE}; only {DAYS_LEFT} are left. | Pawn ticket, 1 to 30 days left | [ ] |
| 6 | அதற்குள் பணத்தைத் தயார் செய்து, கடைக்குப் போய் நகையை மீட்டுக்கொள்ளுங்கள். | Get the money ready before then, go to the shop and redeem your jewel. | Pawn ticket, 1 to 30 days left | [ ] |
| 7 | நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; அது இன்றுதான். | The last date to redeem the jewel is {DEADLINE}; that is today. | Pawn ticket, today is the last day | [ ] |
| 8 | இன்றே கடைக்குப் போய் நகையை மீட்டுக்கொள்ளுங்கள். | Go to the shop today and redeem your jewel. | Pawn ticket, today is the last day | [ ] |
| 9 | நகையை மீட்கக் கடைசித் தேதி {DEADLINE}; அது முடிந்துவிட்டது. | The last date to redeem the jewel was {DEADLINE}; it has passed. | Pawn ticket, past the redemption date | [ ] |
| 10 | {STILL_REDEEMABLE}. | Filled from the s.11(2) row of data/laws.json: even after that time, you can still redeem the article until it is actually sold at auction. | Pawn ticket, past the redemption date | [ ] |
| 11 | மொத்தம் கட்ட வேண்டியது {TOTAL}; நகை இருக்கிறதா என்று இன்றே கடையில் கேளுங்கள். | The total to pay is {TOTAL}; ask at the shop today whether the jewel is still there. | Pawn ticket, past the redemption date | [ ] |
| 12 | {NEXT_SLAB_DATE} முதல் அதிக வட்டி விகிதம் வரும். | From {NEXT_SLAB_DATE} a higher interest rate applies. | Gold loan letter, a dearer slab is ahead | [ ] |
| 13 | அதற்கு முன், {PAY_BY} அன்றே வட்டியைக் கட்டினால், {SAVE} மிச்சமாகும். | If you pay the interest before that, on {PAY_BY} itself, you save {SAVE}. | Gold loan letter, a dearer slab is ahead | [ ] |
| 14 | அடுத்த வட்டி விகிதம் {NEXT_SLAB_DATE} அன்று தொடங்கும். | The next interest rate starts on {NEXT_SLAB_DATE}. | Gold loan letter, a slab is ahead but its rate is not higher | [ ] |
| 15 | கடிதத்தில் உள்ள கடைசி வட்டி விகிதம் இப்போது நடப்பில் உள்ளது. | The last interest rate in the letter now applies. | Gold loan letter, already in the last slab | [ ] |
| 16 | நாள் கூடக் கூட வட்டியும் கூடும்; முடிந்தவரை சீக்கிரம் கட்டுவது நல்லது. | The interest grows with every day; it is better to pay as soon as you can. | Gold loan letter, already in the last slab | [ ] |
| 17 | {PAY_BY}-க்குள் கட்டினால், {SAVE} மிச்சமாகும். | Pay by {PAY_BY} to save {SAVE}. | Home card, a dearer date is ahead | [ ] |
| 18 | இன்றே கட்டினால், {SAVE} மிச்சமாகும். | Pay today to save {SAVE}. | Home card, it costs more from tomorrow | [ ] |
| 19 | காத்திருக்கும் ஒவ்வொரு மாதமும் {PER_30_DAYS} வட்டி கூடும். | {PER_30_DAYS} is added every month you wait. | Home card, interest grows daily (the amount is for 30 days) | [ ] |
| 20 | {DEADLINE}-க்குள் கட்டுங்கள்; அதன் பிறகு கடை நகையை ஏலம் விடலாம். | Pay by {DEADLINE}. After that the shop may auction the jewel. | Pawn ticket, 30 days or less left, in place of the line above | [ ] |
| 21 | அதன் பிறகு கடை நகையை ஏலம் விடலாம். | After that the shop may auction the jewel. | The same, in the summary, right after the last date has been said | [ ] |
