/** Browser only: black boxes over personal details. They are painted into the photo itself, on the phone. */
import { shrink } from "./photo";

/** Parts of the photo's width and height, 0 to 1. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

/** A shorter drag is a tap. A box is never thinner than MIN_SIDE, so a swipe along a line covers the line. Screen pixels. */
const MIN_DRAG = 8;
const MIN_SIDE = 18;

/** The box for a drag between two points on a photo shown at this size, or null for a tap. */
export function boxFrom(a: Point, b: Point, shown: { width: number; height: number }): Box | null {
  if (Math.hypot(a.x - b.x, a.y - b.y) < MIN_DRAG) return null;
  const side = (p: number, q: number, size: number): [at: number, length: number] => {
    const inside = (n: number) => Math.min(Math.max(n, 0), size);
    let [from, to] = [inside(Math.min(p, q)), inside(Math.max(p, q))];
    const short = Math.min(MIN_SIDE, size) - (to - from);
    if (short > 0) {
      from = Math.min(Math.max(from - short / 2, 0), size - Math.min(MIN_SIDE, size));
      to = from + Math.min(MIN_SIDE, size);
    }
    return [from / size, (to - from) / size];
  };
  const [[x, w], [y, h]] = [side(a.x, b.x, shown.width), side(a.y, b.y, shown.height)];
  return { x, y, w, h };
}

const covered = new WeakSet<Blob>();
/** Whether boxes were painted into this photo, since the app was opened. */
export const isCovered = (photo: Blob) => covered.has(photo);

/**
 * The only photo the app goes on with. Without boxes it is the shrunk one, unchanged. With boxes it
 * is drawn again from the picked file with the boxes in it; if that fails it throws, and nothing is used.
 */
export async function finishPhoto(file: Blob, shrunk: Blob, boxes: Box[]): Promise<Blob> {
  if (boxes.length === 0) return shrunk;
  const photo = await shrink(file, boxes);
  covered.add(photo);
  return photo;
}
