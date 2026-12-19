import { useEffect, useRef, useState, type RefObject } from "react";
import { watchFileDrag } from "../fileDragWatch";
import { registerFileDropHandler } from "../fileDrop";

// While `active` and the support window that holds `within` is on screen,
// files dropped anywhere on lpm's window go to `onDrop`, ahead of whatever
// they land on, and `dragging` says some are on their way. While the window
// has stepped aside, as for a recording, drops go where they land.
export function useSupportDrop(
  active: boolean,
  within: RefObject<HTMLElement | null>,
  onDrop: (paths: string[]) => void,
): boolean {
  const [dragging, setDragging] = useState(false);
  const latest = useRef(onDrop);
  useEffect(() => {
    latest.current = onDrop;
  });

  useEffect(() => {
    if (!active) return;
    const onScreen = () => !!within.current?.getClientRects().length;
    const unwatch = watchFileDrag(
      () => setDragging(onScreen()),
      () => setDragging(false),
    );
    const unregister = registerFileDropHandler(
      "support-attach",
      (_x, _y, paths) => {
        if (paths.length === 0 || !onScreen()) return false;
        latest.current(paths);
        return true;
      },
      { first: true },
    );
    return () => {
      unwatch();
      unregister();
      setDragging(false);
    };
  }, [active, within]);

  return dragging;
}
