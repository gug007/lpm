import { useCallback, useMemo, useRef, useState } from "react";
import type { GalleryItem } from "../../gallery/galleryModel";
import { useEventListener } from "../../hooks/useEventListener";
import { blockingDialogOpen } from "../ui/blockingDialog";

const NONE: ReadonlySet<string> = new Set();

/** The Gallery files ticked among `items`, the ones shown. `quiet` leaves Escape
 *  to what's open over the grid. */
export function useGalleryPicks(items: GalleryItem[], active: boolean, quiet: boolean) {
  const [ticked, setTicked] = useState(NONE);
  const picked = useMemo(() => (ticked.size === 0 ? [] : items.filter((item) => ticked.has(item.path))), [items, ticked]);
  const paths = useMemo(() => (picked.length === 0 ? NONE : new Set(picked.map((item) => item.path))), [picked]);
  const from = useRef<string | null>(null);
  const now = useRef({ items, paths });
  now.current = { items, paths };

  const toggle = useCallback((path: string, range: boolean) => {
    const { items, paths } = now.current;
    const next = new Set(paths);
    const start = range && next.size > 0 ? items.findIndex((item) => item.path === from.current) : -1;
    const end = items.findIndex((item) => item.path === path);
    if (start >= 0 && end >= 0) {
      for (const item of items.slice(Math.min(start, end), Math.max(start, end) + 1)) next.add(item.path);
    } else {
      if (!next.delete(path)) next.add(path);
      from.current = path;
    }
    setTicked(next);
  }, []);
  const clear = useCallback(() => setTicked(NONE), []);

  useEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || quiet || blockingDialogOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      clear();
    },
    window,
    active && picked.length > 0,
    true,
  );

  return { picked, paths, toggle, clear };
}
