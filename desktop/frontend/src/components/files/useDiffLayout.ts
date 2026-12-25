import { useStoredFlag } from "./useStoredFlag";

// Every stack of diffs shares one reader zoom, apart from the editor's.
export const CHANGES_ZOOM_KEY = "lpm:filesChangesZoom";
const SIDE_BY_SIDE_KEY = "lpm:filesDiffSplit";
const WORD_WRAP_KEY = "lpm:filesDiffWrap";

// How a stack of diffs is laid out, remembered for the next one.
export function useDiffLayout() {
  const [sideBySide, showSideBySide] = useStoredFlag(SIDE_BY_SIDE_KEY, true);
  const [wordWrap, showWordWrap] = useStoredFlag(WORD_WRAP_KEY, false);
  return { sideBySide, showSideBySide, wordWrap, showWordWrap };
}
