"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { boxFrom, dragged, finishPhoto, grabAt, handleStyle, type Box, type Grab, type Point } from "../lib/app/cover";
import { fill, T } from "../lib/app/strings";
import { useLang } from "./lang";

const percent = (n: number) => `${n * 100}%`;

/** Between picking a photo and using it: black boxes over personal details, or Skip. Works on the phone alone. */
export function CoverPhoto({ file, shrunk, label, onDone }: { file: Blob; shrunk: Blob; label: string; onDone: (photo: Blob) => void }) {
  const { t } = useLang();
  const [url, setUrl] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [now, setNow] = useState<Box | null>(null);
  /** The box with the handle: the last one drawn or touched. */
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const shown = useRef(shrunk);
  const from = useRef<{ id: number; at: Point; held: (Grab & { box: Box }) | null } | null>(null);
  useEffect(() => {
    shown.current = shrunk;
    const made = URL.createObjectURL(shrunk);
    setUrl(made);
    setDrawing(false); setBoxes([]); setSelected(null); setNow(null); setFailed(false); setBusy(false); // another photo was picked
    from.current = null;
    return () => URL.revokeObjectURL(made);
  }, [shrunk]);

  const place = (e: PointerEvent<HTMLDivElement>) => {
    const area = e.currentTarget.getBoundingClientRect();
    return { at: { x: e.clientX - area.left, y: e.clientY - area.top }, size: area };
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!drawing || busy || from.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId); // so a drag may end outside the photo
    const { at, size } = place(e);
    const grab = grabAt(at, boxes, selected, size);
    from.current = { id: e.pointerId, at, held: grab && { ...grab, box: boxes[grab.index]! } };
    setSelected(grab ? grab.index : null);
  };
  const put = (index: number, box: Box) => setBoxes((all) => all.map((b, i) => (i === index ? box : b)));
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current?.id !== e.pointerId) return;
    const { at, size } = place(e);
    const { at: start, held } = from.current;
    if (held) put(held.index, dragged(held.box, held.how, { x: at.x - start.x, y: at.y - start.y }, size));
    else setNow(boxFrom(start, at, size));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current?.id !== e.pointerId) return;
    const { at, size } = place(e);
    const { at: start, held } = from.current;
    move(e);
    from.current = null;
    setNow(null);
    const box = held ? null : boxFrom(start, at, size);
    if (!box) return;
    setBoxes([...boxes, box]);
    setSelected(boxes.length);
  };
  /** The browser took the touch over, for example to zoom with two fingers. */
  const drop = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current?.id !== e.pointerId) return;
    const { held } = from.current;
    if (held) put(held.index, held.box);
    from.current = null;
    setNow(null);
  };
  const done = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const photo = await finishPhoto(file, shrunk, boxes);
      if (shown.current === shrunk) onDone(photo);
    } catch {
      if (shown.current !== shrunk) return;
      setFailed(true); // the uncovered photo is never used instead
      setBusy(false);
    }
  };

  return (
    <div className="cover">
      <p className="hint">{t(T.coverHint)}</p>
      {drawing && <p><strong>{t(T.coverDrag)}</strong></p>}
      {url && (
        <div className={`cover-photo ${drawing ? "drawing" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={drop}>
          <img src={url} alt={label} draggable={false} />
          {[...boxes, ...(now ? [now] : [])].map((b, i) => <span key={i} style={{ left: percent(b.x), top: percent(b.y), width: percent(b.w), height: percent(b.h) }} />)}
          {selected !== null && boxes[selected] && <i aria-hidden="true" className="handle" style={handleStyle(boxes[selected])} />}
        </div>
      )}
      {drawing && <p role="status" className="hint">{fill(t(T.coverCount), { n: boxes.length })}{boxes.length > 0 && <> {t(T.coverAdjust)}</>}</p>}
      {failed && <p role="alert" className="error">{t(T.coverFailed)}</p>}
      {drawing ? (
        <div className="buttons">
          <button type="button" disabled={busy || boxes.length === 0} onClick={() => { setBoxes((all) => all.slice(0, -1)); setSelected(null); }}>{t(T.coverUndo)}</button>
          <button type="button" className="main" disabled={busy || boxes.length === 0} onClick={done}>{t(T.coverDone)}</button>
        </div>
      ) : <button type="button" className="main" onClick={() => setDrawing(true)}>{t(T.cover)}</button>}
      {boxes.length === 0 && <button type="button" disabled={busy} onClick={() => onDone(shrunk)}>{t(T.coverSkip)}</button>}
    </div>
  );
}
