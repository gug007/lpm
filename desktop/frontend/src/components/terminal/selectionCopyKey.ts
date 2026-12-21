import type { Terminal } from "@xterm/xterm";
import { isWindows } from "../../platform";
import { isLetterChord } from "./copySelection";

// Windows terminals copy on a plain Ctrl+C while text is selected and send the
// interrupt otherwise, and that is the chord Windows users reach for. Without
// it the Ctrl+C meant as a copy lands in the program: an agent takes it as
// quit. The copy drops the selection, so the next press interrupts, and the
// rest of a press that copied (its repeats and its release) goes nowhere — a
// key held a moment too long must not turn into that interrupt.
export function selectionCopyKey(
  term: Pick<Terminal, "hasSelection" | "clearSelection">,
  copy: () => void,
  windows: boolean = isWindows,
): (e: KeyboardEvent) => boolean {
  let copied = false;
  return (e) => {
    if (!windows || !isLetterChord(e, "c")) return false;
    if (e.type === "keyup") {
      const swallow = copied;
      copied = false;
      return swallow;
    }
    if (e.type === "keydown" && !e.repeat) {
      copied = e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && term.hasSelection();
      if (copied) {
        copy();
        term.clearSelection();
      }
    }
    if (copied) e.preventDefault();
    return copied;
  };
}
