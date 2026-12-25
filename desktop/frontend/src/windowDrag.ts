interface DraggedWindow {
  startDragging: () => Promise<void>;
  toggleMaximize: () => Promise<void>;
}

function isDragArea(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return getComputedStyle(target).getPropertyValue("--app-draggable").trim() === "drag";
}

// Window dragging. The app marks draggable chrome with the inheriting CSS
// custom property `--app-draggable: drag` (class `.app-drag`) and excludes
// interactive bits with `--app-draggable: no-drag`. Tauri has no native
// equivalent, so translate: on primary-button mousedown, if the target's
// computed `--app-draggable` resolves to "drag", start an OS window drag
// (double-click toggles maximize). Keeps all component markup unchanged.
export function installWindowDrag(win: DraggedWindow, doc: Document = document): () => void {
  const onMouseDown = (e: MouseEvent) => {
    if (e.button !== 0 || !isDragArea(e.target)) return;
    e.preventDefault();
    void win.startDragging().catch(() => {});
  };
  const onDoubleClick = (e: MouseEvent) => {
    if (e.button !== 0 || !isDragArea(e.target)) return;
    void win.toggleMaximize().catch(() => {});
  };
  doc.addEventListener("mousedown", onMouseDown, { capture: true });
  doc.addEventListener("dblclick", onDoubleClick);
  return () => {
    doc.removeEventListener("mousedown", onMouseDown, { capture: true });
    doc.removeEventListener("dblclick", onDoubleClick);
  };
}
