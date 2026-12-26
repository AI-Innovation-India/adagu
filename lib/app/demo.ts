/**
 * Demo mode: the 8 synthetic documents with what Sarvam really returned for them, saved in
 * data/samples/demo/. Only the reading and the voice are saved. The figures are worked out live.
 */
import readings from "../../data/samples/demo/readings.json";
import type { DocumentKind } from "../documents/schemas";
import { draftFromRead, type Draft } from "./draft";

export interface DemoDocument {
  id: string;
  kind: DocumentKind;
  name: string;
  draft: Draft;
  photos: string[];
}

export const DEMO: readonly DemoDocument[] = Object.entries(readings.documents).map(([id, read]) => {
  const kind = id.startsWith("T") ? "pawn_ticket" : "gold_loan_letter";
  const draft = draftFromRead(kind, read as never);
  const photos = (kind === "pawn_ticket" ? [`${id}_front.jpg`, `${id}_back.jpg`] : [`${id}.jpg`]).map((f) => `/demo-files/${f}`);
  return { id, kind, name: (draft.fields.shop ?? draft.fields.lender)?.value ?? id, draft, photos };
});

/** As confirmed, for the family list and each result. Sarvam did not find T5's licence number; no figure depends on it. */
export function demoTickets() {
  return DEMO.map(({ id, draft }, i) => {
    const licence = draft.fields.licence_no;
    const fields = licence && !licence.value ? { ...draft.fields, licence_no: { ...licence, absent: true } } : draft.fields;
    return { id, createdAt: DEMO.length - i, draft: { ...draft, fields }, confirmed: true, photos: [] };
  });
}
