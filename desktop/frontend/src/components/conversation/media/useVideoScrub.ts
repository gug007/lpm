import { useEffect, useRef, useState, type PointerEvent } from "react";

// A pointer on its way elsewhere, or a chat scrolling under it, doesn't start one.
const REST_MS = 120;

/** The second of a video a mouse resting over its still points at, along its
 *  width; null while there's none. */
export function useVideoScrub(length: number) {
  const [at, setAt] = useState<number | null>(null);
  const share = useRef(0);
  const timer = useRef<number | null>(null);
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const point = () => setAt(Math.min(Math.floor(share.current * length), Math.max(Math.ceil(length) - 1, 0)));
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse" || !(length > 0)) return;
    const box = e.currentTarget.getBoundingClientRect();
    share.current = Math.min(Math.max((e.clientX - box.left) / Math.max(box.width, 1), 0), 1);
    if (at !== null) point();
    else timer.current ??= window.setTimeout(point, REST_MS);
  };
  const onPointerLeave = () => {
    stop();
    setAt(null);
  };
  return { at, over: { onPointerMove, onPointerLeave } };
}
