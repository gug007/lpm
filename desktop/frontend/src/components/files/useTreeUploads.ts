import { useEffect, useId, useRef, type RefObject } from "react";
import { pointInBox, registerFileDropHandler } from "../../fileDrop";
import { composerDragActive } from "../../hooks/useComposerDragMove";
import type { TreeCursorStore } from "./treeCursor";
import { folderFor } from "./treeEdits";
import type { TreeRow } from "./treeModel";
import type { FileUploads } from "./useFileUploads";

export const ROW_PATH_ATTR = "data-files-row";
export const DROPPING_ATTR = "data-files-dropping";

interface TreeUploadsOptions {
  listRef: RefObject<HTMLDivElement | null>;
  cursorStore: TreeCursorStore;
  items: TreeRow[];
  ensureVisible: (index: number) => boolean;
  // Absent where files can't be dropped.
  uploads?: Pick<FileUploads, "arrived" | "send">;
}

// Files dropped on the tree from outside the app go into the folder under them,
// marked while they are held over it, and are selected once they arrive.
export function useTreeUploads({ listRef, cursorStore, items, ensureVisible, uploads }: TreeUploadsOptions): void {
  const id = useId();
  const latest = useRef({ items, uploads });
  latest.current = { items, uploads };
  const takes = !!uploads;

  useEffect(() => {
    const list = listRef.current;
    if (!takes || !list) return;
    // The folder a drop at this point goes into, null when it isn't on the list.
    const folderAt = (x: number, y: number): string | null => {
      if (!pointInBox(list, x, y)) return null;
      const path = document.elementFromPoint(x, y)?.closest(`[${ROW_PATH_ATTR}]`)?.getAttribute(ROW_PATH_ATTR);
      return folderFor(latest.current.items.find((it) => it.path === path) ?? null);
    };
    let dragging = false;
    const mark = (dir: string | null) => {
      cursorStore.setState({ dropDir: dir || null });
      list.toggleAttribute(DROPPING_ATTR, dir === "");
    };
    const onEnter = () => {
      dragging = true;
    };
    const onOver = (e: Event) => {
      if (!dragging || composerDragActive()) return;
      const [x, y] = (e as CustomEvent<[number, number]>).detail ?? [];
      if (typeof x === "number" && typeof y === "number") mark(folderAt(x, y));
    };
    const onEnd = () => {
      dragging = false;
      mark(null);
    };
    const off = registerFileDropHandler(`files:${id}`, (x, y, paths) => {
      const dir = folderAt(x, y);
      if (dir === null) return false;
      latest.current.uploads?.send(dir, paths);
      return true;
    });
    window.addEventListener("app:handleDragEnter", onEnter);
    window.addEventListener("app:handleDragOver", onOver);
    window.addEventListener("app:handleDragLeave", onEnd);
    window.addEventListener("app:filesDropped", onEnd);
    return () => {
      off();
      onEnd();
      window.removeEventListener("app:handleDragEnter", onEnter);
      window.removeEventListener("app:handleDragOver", onOver);
      window.removeEventListener("app:handleDragLeave", onEnd);
      window.removeEventListener("app:filesDropped", onEnd);
    };
  }, [takes, listRef, cursorStore, id]);

  // The focus stays where it is: an upload can end long after it was started.
  const arrived = uploads?.arrived;
  useEffect(() => {
    if (!arrived?.length) return;
    cursorStore.setState({ arrived: new Set(arrived), cursorPath: arrived[0] });
    ensureVisible(latest.current.items.findIndex((it) => it.path === arrived[0]));
  }, [arrived, cursorStore, ensureVisible]);
}
