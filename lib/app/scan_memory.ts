/** Browser only. What is on the scan screen, so that going back to it finds the photos still there. */
import type { DocumentKind } from "../documents/schemas";

export interface Scan {
  kind: DocumentKind | null;
  front: Blob | null;
  back: Blob | null;
  /** The ticket these photos were last read into. */
  read: { id: string; kind: DocumentKind; photos: Blob[] } | null;
}
const EMPTY: Scan = { kind: null, front: null, back: null, read: null };
let scan = EMPTY;
export const lastScan = () => scan;
export const keepScan = (next: Partial<Scan>) => { scan = { ...scan, ...next }; };
/** Called by the home screen: a scan started from there is a new one. */
export const forgetScan = () => { scan = EMPTY; };
