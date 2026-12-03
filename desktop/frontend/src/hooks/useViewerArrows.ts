import { arrowStep } from "../keys";
import { useEventListener } from "./useEventListener";

const TYPING = new Set(["INPUT", "TEXTAREA", "VIDEO"]);

// ← and → step through a full-window viewer, in the capture phase ahead of the
// terminal's own keys. A focused video keeps its arrows for seeking.
export function useViewerArrows(step: (by: -1 | 1) => void, enabled = true) {
  useEventListener(
    "keydown",
    (e) => {
      const by = arrowStep(e);
      if (!by || (e.target instanceof HTMLElement && TYPING.has(e.target.tagName))) return;
      e.preventDefault();
      e.stopPropagation();
      step(by);
    },
    window,
    enabled,
    true,
  );
}
