/** Exact interest arithmetic shared by pawn tickets and gold loan letters. */
import type { RateUnit } from "./normalise";

/** Why no figure can be given. The app shows a message for each, never a number. */
export type RuleProblem = "needs_convention" | "as_of_before_start" | "past_last_slab" | "invalid_input";
export type RuleResult<T> = ({ ok: true } & T) | { ok: false; problem: RuleProblem };

export const problem = (p: RuleProblem) => ({ ok: false, problem: p }) as const;

export interface Rate {
  /** Decimal text as confirmed by the user, such as "1.25". */
  rate: string;
  unit: RateUnit;
}

/** An exact fraction, so nothing is rounded before the end. */
interface Fraction {
  num: bigint;
  den: bigint;
}

/** Yearly rate as a fraction of the principal. A monthly rate counts 12 times. Null if not a rate. */
export function annualRate({ rate, unit }: Rate): Fraction | null {
  const m = rate.match(/^(\d+)(?:\.(\d+))?$/);
  if (!m || (unit !== "per_month" && unit !== "per_annum")) return null;
  const decimals = m[2] ?? "";
  const num = BigInt(m[1]! + decimals) * (unit === "per_month" ? 12n : 1n);
  return num === 0n ? null : { num, den: 100n * 10n ** BigInt(decimals.length) };
}

/** principal x yearly rate x years, where years = yearsNum / yearsDen. Rounds half up to a paisa, once. */
export function interestPaise(principalPaise: number, annual: Fraction, yearsNum: number, yearsDen: number): number {
  const num = BigInt(principalPaise) * annual.num * BigInt(yearsNum);
  const den = annual.den * BigInt(yearsDen);
  return Number((2n * num + den) / (2n * den));
}

/** Whole paise, more than zero, up to 100 crore rupees so sums stay exact. */
export const isPrincipal = (paise: number) => Number.isSafeInteger(paise) && paise > 0 && paise <= 1e11;

/** Paise for display, grouped the Indian way: 12447123 is "₹1,24,471.23". */
export function formatRupees(paise: number): string {
  const [whole, decimals] = formatPaise(paise).split(".") as [string, string];
  return `${whole.startsWith("-") ? "-" : ""}₹${whole.replace("-", "").replace(/\B(?=(\d{2})*\d{3}$)/g, ",")}.${decimals}`;
}

/** Paise as rupees with two decimals: 281250 is "2812.50". */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new RangeError("paise must be a whole number");
  const digits = String(Math.abs(paise)).padStart(3, "0");
  return `${paise < 0 ? "-" : ""}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}
