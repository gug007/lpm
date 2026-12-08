import { create } from "zustand";

// The terminals whose composer holds something unsent, for what makes way for
// it. Drafts change on every keystroke; this only as one starts or empties.
const useComposerWritingStore = create<Record<string, true>>(() => ({}));

export function setComposerWriting(terminalId: string, writing: boolean): void {
  useComposerWritingStore.setState((state) => {
    if (!!state[terminalId] === writing) return state;
    if (writing) return { ...state, [terminalId]: true };
    const { [terminalId]: _gone, ...rest } = state;
    return rest;
  }, true);
}

export function useComposerWriting(terminalId: string): boolean {
  return useComposerWritingStore((state) => !!state[terminalId]);
}
