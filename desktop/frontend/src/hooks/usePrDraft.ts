import { useCallback, useRef, useState } from "react";
import { clearPrDraft, prDraft, savePrDraft, type PrText } from "../store/prDrafts";

const EMPTY: PrText = { title: "", description: "" };

export interface PrDraftState extends PrText {
  /** When the text brought back on opening was written, while it's still there. */
  savedAt: number | null;
  /** Reads what this branch has kept. True when there was something. */
  restore: () => boolean;
  /** `keep: false` shows text without making it a draft: what was written for
   *  the user on opening, which opening again writes anew. */
  write: (part: Partial<PrText>, keep?: boolean) => void;
  clear: () => void;
  /** The pull request exists, so its draft goes and the text stays. */
  forget: () => void;
}

/** The Create PR dialog's title and description, kept per branch. */
export function usePrDraft(projectPath: string, branch: string): PrDraftState {
  const [text, setText] = useState(EMPTY);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const latest = useRef(text);

  const show = useCallback((next: PrText) => {
    latest.current = next;
    setText(next);
  }, []);

  const restore = useCallback(() => {
    const kept = prDraft(projectPath, branch);
    show(kept ? { title: kept.title, description: kept.description } : EMPTY);
    setSavedAt(kept?.savedAt ?? null);
    return kept !== null;
  }, [projectPath, branch, show]);

  const write = useCallback(
    (part: Partial<PrText>, keep = true) => {
      show({ ...latest.current, ...part });
      if (keep) savePrDraft(projectPath, branch, latest.current);
    },
    [projectPath, branch, show],
  );

  const forget = useCallback(() => {
    clearPrDraft(projectPath, branch);
    setSavedAt(null);
  }, [projectPath, branch]);

  const clear = useCallback(() => {
    show(EMPTY);
    forget();
  }, [show, forget]);

  const empty = !text.title.trim() && !text.description.trim();
  return { ...text, savedAt: empty ? null : savedAt, restore, write, clear, forget };
}
