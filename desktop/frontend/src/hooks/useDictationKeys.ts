import { useEffect } from "react";
import { staysUp, useDictationStore, type DictationPhase } from "../store/dictation";
import { sendsDictation } from "../dictation/hosted";
import { isImeComposing } from "../imeComposing";

// While dictating, Return finishes and inserts the text, ⌘↵ sends it too where
// the field can, and Esc cancels, a long take only when pressed twice — taken
// ahead of the composer, whose own Return would send the half-spoken prompt. An
// error notice gives Esc back once it's dismissed; one that stays up takes Esc
// only from the box it's in.
export function useDictationKeys(phase: DictationPhase) {
  useEffect(() => {
    if (phase === "idle") return;
    const onKey = (e: KeyboardEvent) => {
      if (isImeComposing(e)) return;
      const { stop, discard, error, target } = useDictationStore.getState();
      if (e.key === "Escape") {
        const scope = target?.element.closest("[data-dictation-scope]") ?? target?.element;
        if (error && staysUp(error) && !scope?.contains(e.target as Node | null)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        discard();
      } else if (e.key === "Enter" && phase !== "error") {
        // On one of the question's own buttons Return presses it.
        if ((e.target as Element | null)?.closest?.("[data-dictation-ask] button")) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const send = e.metaKey && !e.shiftKey && !e.altKey && !e.ctrlKey && sendsDictation(target?.element ?? null);
        if (send) stop(true);
        else if (phase === "recording") stop();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [phase]);
}
