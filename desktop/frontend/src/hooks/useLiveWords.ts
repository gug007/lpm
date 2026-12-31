import type { RefObject } from "react";
import { useDictationStore } from "../store/dictation";

// Whether a live model is writing the take's words, and they go into this field.
export function useLiveWords(fieldRef: RefObject<HTMLElement | null>): boolean {
  const target = useDictationStore((s) => s.target?.element ?? null);
  const writing = useDictationStore((s) => s.live && s.partial !== "");
  return writing && target !== null && fieldRef.current === target;
}
