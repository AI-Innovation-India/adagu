/** Tidies printed text: one Unicode form, plain digits and single spaces. */
export function clean(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[௦-௯]/g, (d) => String(d.charCodeAt(0) - 0x0be6))
    .replace(/\s+/g, " ")
    .trim();
}
