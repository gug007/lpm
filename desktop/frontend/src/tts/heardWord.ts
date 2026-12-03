import { bringIntoView } from "../conversation/bringIntoView";
import { canHighlight } from "../conversation/findHighlights";
import { prefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { backToReading } from "./followReading";
import { scrollerOf } from "./speechMarks";

// The word being heard, as a chat answer marks it, brought back into view for
// a reader who scrolled away. Following it again picks up from there.
export function showHeardWord(): boolean {
  if (!canHighlight()) return false;
  if (backToReading()) return true;
  const marked = CSS.highlights.get("speech-word");
  const range = marked && ([...marked][0] as Range | undefined);
  const scroller = range && scrollerOf(range.startContainer.parentElement);
  if (!range || !scroller) return false;
  bringIntoView(scroller, range, !prefersReducedMotion());
  return true;
}
