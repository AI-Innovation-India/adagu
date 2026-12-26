/**
 * A sample is worked out for a fixed day, so "today" in advice would be wrong on any other. It is
 * named instead: "25 டிசம்பர் அன்றே", not "இன்றே".
 */
import { formatDate } from "../rules/dates";
import { spokenDate } from "../rules/tamil_numbers";
import { DEMO_DATE } from "./demo_date";

const shown = formatDate(DEMO_DATE, "ta").replace(/ \d{4}$/, "");
const spoken = spokenDate(DEMO_DATE).slice(spokenDate(DEMO_DATE).indexOf(shown.split(" ")[1]!));
const english = formatDate(DEMO_DATE, "en").replace(/ \d{4}$/, "");

export const demoWords = (text: string, as: "shown" | "spoken" = "shown") =>
  text.replaceAll("இன்றே", `${as === "shown" ? shown : spoken} அன்றே`).replace(/\btoday\b/g, `on ${english}`);
