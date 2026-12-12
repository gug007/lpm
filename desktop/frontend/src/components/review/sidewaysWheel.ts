import type * as monacoNs from "monaco-editor";
import { isMac } from "../../platform";

const LINE_PX = 40;

type Wheel = Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "shiftKey" | "ctrlKey" | "metaKey">;

// How far a wheel event pans sideways, or 0 when it is an upright scroll. Off
// the Mac a shift+wheel scrolls sideways, as Monaco's own wheel handling did.
export function sidewaysDelta(e: Wheel, mac: boolean): number {
  if (e.ctrlKey || e.metaKey) return 0;
  const shifted = !mac && e.shiftKey && e.deltaX === 0;
  const dx = shifted ? e.deltaY : e.deltaX;
  const dy = shifted ? 0 : e.deltaY;
  if (Math.abs(dx) <= Math.abs(dy)) return 0;
  return e.deltaMode === 1 /* DOM_DELTA_LINE */ ? dx * LINE_PX : dx;
}

// The stack's editors leave the wheel to the page (scrollbar.handleMouseWheel
// off), so a sideways scroll pans the side under the pointer here; an upright
// one goes on to the stack.
export function panSidewaysOnWheel(
  host: HTMLElement,
  editor: monacoNs.editor.IStandaloneDiffEditor,
): void {
  host.addEventListener(
    "wheel",
    (e) => {
      const dx = sidewaysDelta(e, isMac);
      if (!dx) return;
      const side = [editor.getModifiedEditor(), editor.getOriginalEditor()].find((ed) =>
        ed.getDomNode()?.contains(e.target as Node),
      );
      if (!side) return;
      const before = side.getScrollLeft();
      side.setScrollLeft(before + dx);
      if (side.getScrollLeft() !== before) e.preventDefault();
    },
    { passive: false },
  );
}
