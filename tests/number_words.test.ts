/** One table of number words, read in questions about a ticket or letter and in what the voice agent sends. */
import { describe, expect, test } from "vitest";
import { compareQuestion } from "../lib/app/compare_question";
import { daysNamed } from "../lib/app/later_question";
import { agentQuote, agentReadBack } from "../lib/rules/agent_quote";
import { comparisonAnswer } from "../lib/rules/compare";
import { BIG_AMOUNT, numberSaid } from "../lib/rules/number_words";
import { resultOf } from "../scripts/ask_check";

const TODAY = "2026-12-25";
const [T1, L3] = [resultOf("T1"), resultOf("L3")];

describe("a number said in words", () => {
  test.each([
    ["ஒன்றரை சதவீதம்", 1.5], ["இரண்டரை லட்சம்", 250_000], ["அரை சதவீதம்", 0.5], ["ஒன்னரை", 1.5], ["அரை லட்சம்", 50_000], ["ஒன்றரை லட்சம் ரூபாய்", 150_000],
    ["2.5 லட்சம்", 250_000], ["1.1 கோடி", 11_000_000], ["ஒரு லட்சம்", 100_000], ["50000.0", 50_000],
  ])("%s", (text, n) => expect(numberSaid(text)).toBe(n));
  test.each(["", "லட்சம்", "50,000", "5e4", "12%", "ஒன்று அரை சதவீதம்", "தரை", "அரைகுறை", "இரண்டரை லட்சம் ஐந்து"])("not guessed: %s", (text) => expect(numberSaid(text)).toBeNull());
  test("an amount word is told from an ordinary ending", () => {
    for (const text of ["இரண்டரை லட்சத்துக்கு", "ஐம்பதாயிரம்", "ஆயிரத்து ஐநூறு", "ஒரு கோடி"]) expect(BIG_AMOUNT.test(text), text).toBe(true);
    for (const text of ["எவ்வளவாயிருக்கும்?", "குறைவாயிருக்குமா?"]) expect(BIG_AMOUNT.test(text), text).toBe(false);
  });
});

describe("in a question about a ticket or a letter", () => {
  test.each([["ஒன்றரை", "1.5"], ["அரை", "0.5"], ["இரண்டரை", "2.5"]])("%s சதவீதம் is %s%%, on both, and is said the same way back", (word, rate) => {
    for (const result of [T1, L3]) {
      const answer = compareQuestion(`வேற கடையில மாசத்துக்கு ${word} சதவீதம்னா எவ்வளவாயிருக்கும்?`, result)!;
      expect(answer).toEqual(comparisonAnswer(result, { rate, unit: "per_month" }));
      expect(answer.shown).toContain(`மாதத்துக்கு ${rate}%`);
      expect(answer.spoken).toContain(`மாதத்துக்கு ${word} சதவீதம்`);
    }
  });
  test("a half after another number is not taken for 0.5%", () => {
    for (const said of ["ஒன்று அரை", "9 அரை"]) expect(compareQuestion(`வேற கடையில மாசத்துக்கு ${said} சதவீதம்னா எவ்வளவு?`, T1), said).toBeUndefined();
  });
  test("another loan amount is never answered with this loan's figures", () => {
    for (const amount of ["இரண்டரை லட்சத்துக்கு", "இரண்டரை லட்சம் கடனுக்கு", "2.5 லட்சத்துக்கு", "ஐம்பதாயிரம் ரூபாய்க்கு"])
      expect(compareQuestion(`பேங்க்ல ${amount} 9%னா எவ்வளவு?`, L3), amount).toBeUndefined();
  });
  test("half a month and half a year", () => {
    expect(daysNamed("அரை மாசம் கழிச்சு கட்டினா?", TODAY)).toEqual(["2027-01-09"]);
    expect(daysNamed("அரை வருஷம் கழிச்சு கட்டினா?", TODAY)).toEqual(["2027-06-25"]);
  });
});

test("the voice agent reads the same words", () => {
  const [words, numbers] = [["இரண்டரை லட்சம்", "ஒன்றரை சதவீதம்"], [250_000, 1.5]].map(([principal, rate]) => ({ principal, rate, pawn_date: "2026-03-10", rate_period: "month" }));
  expect(agentQuote(words, TODAY)).toEqual(agentQuote(numbers, TODAY));
  expect(agentQuote(words, TODAY).figures!.interestPaise).toBe(3_575_342); // by hand: 2,50,000 x 0.18 x 290 / 365 = 35,753.4246...
  expect(agentReadBack(words, TODAY)).toBe("நீங்கள் சொன்னது: இரண்டு லட்சத்து ஐம்பதாயிரம் ரூபாய், மார்ச் பத்து 2026, மாசத்துக்கு ஒன்றரை சதவீதம். சரியா?");
});
