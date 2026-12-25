/** Writes docs/tamil_review.md from the templates, so the list to review always matches the app. */
import { writeFileSync } from "node:fs";
import { reviewDocument } from "./tamil_review_doc";

const { text, count } = reviewDocument();
writeFileSync("docs/tamil_review.md", text);
console.log(`docs/tamil_review.md: ${count} lines to review`);
