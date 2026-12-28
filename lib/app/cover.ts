/** Browser only: black boxes over personal details. They are painted into the photo itself, on the phone. */
import { shrink } from "./photo";

/** Parts of the photo's width and height, 0 to 1. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Point { x: number; y: number }

/** A shorter drag is a tap. A box follows the finger, but is never thinner than MIN_SIDE. Screen pixels. */
const MIN_DRAG = 8;
const MIN_SIDE = 6;

export interface Size { width: number; height: number }

/** The box for a drag between two points on a photo shown at this size, or null for a tap. */
export function boxFrom(a: Point, b: Point, shown: Size): Box | null {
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

/** The corner handle, in screen pixels. It hangs outside the bottom right corner, so that a thin box can still be held in the middle. */
export const HANDLE = 28;
const HANDLE_OVERLAP = 4;
/** How far beside the selected box a finger still holds it. Less than a line of print, so the next line can be drawn on. */
const SLOP = 4;

/** The same place for the screen and for the finger: at the corner, but never outside the photo. */
export const handleStyle = ({ x, y, w, h }: Box) => ({
  left: `min(${(x + w) * 100}% - ${HANDLE_OVERLAP}px, 100% - ${HANDLE}px)`,
  top: `min(${(y + h) * 100}% - ${HANDLE_OVERLAP}px, 100% - ${HANDLE}px)`,
});
function onHandle({ x, y, w, h }: Box, at: Point, { width, height }: Size): boolean {
  const left = Math.min((x + w) * width - HANDLE_OVERLAP, width - HANDLE);
  const top = Math.min((y + h) * height - HANDLE_OVERLAP, height - HANDLE);
  return at.x >= left && at.x <= left + HANDLE && at.y >= top && at.y <= top + HANDLE;
}

export interface Grab { how: "move" | "resize"; index: number }

/** What a finger put down here takes hold of. Null: nothing, so it draws a new box. Only the selected box has a handle. */
export function grabAt(at: Point, boxes: readonly Box[], selected: number | null, shown: Size): Grab | null {
  const inside = ({ x, y, w, h }: Box, slop: number) =>
    at.x >= x * shown.width - slop && at.x <= (x + w) * shown.width + slop && at.y >= y * shown.height - slop && at.y <= (y + h) * shown.height + slop;
  const held = selected === null ? undefined : boxes[selected];
  if (held && onHandle(held, at, shown)) return { how: "resize", index: selected! };
  const index = boxes.findLastIndex((box) => inside(box, 0)); // the one on top
  if (index !== -1) return { how: "move", index };
  return held && inside(held, SLOP) ? { how: "move", index: selected! } : null;
}

/** The box after the finger that holds it has gone this far, in screen pixels. It stays inside the photo. */
export function dragged({ x, y, w, h }: Box, how: Grab["how"], by: Point, shown: Size): Box {
  const [dx, dy] = [by.x / shown.width, by.y / shown.height];
  const within = (n: number, least: number, most: number) => Math.max(least, Math.min(n, most));
  if (how === "move") return { x: within(x + dx, 0, 1 - w), y: within(y + dy, 0, 1 - h), w, h };
  return { x, y, w: within(w + dx, Math.min(MIN_SIDE / shown.width, 1 - x), 1 - x), h: within(h + dy, Math.min(MIN_SIDE / shown.height, 1 - y), 1 - y) };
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
