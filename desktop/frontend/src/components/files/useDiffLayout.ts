import { useCallback, useState } from "react";

// Every stack of diffs shares one reader zoom, apart from the editor's.
export const CHANGES_ZOOM_KEY = "lpm:filesChangesZoom";
const SIDE_BY_SIDE_KEY = "lpm:filesDiffSplit";
const WORD_WRAP_KEY = "lpm:filesDiffWrap";

function useStoredFlag(key: string, fallback: boolean) {
  const [on, setOn] = useState(() => {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === "1";
  });
  const set = useCallback(
    (next: boolean) => {
      localStorage.setItem(key, next ? "1" : "0");
      setOn(next);
    },
    [key],
  );
  return [on, set] as const;
}

// How a stack of diffs is laid out, remembered for the next one.
export function useDiffLayout() {
  const [sideBySide, showSideBySide] = useStoredFlag(SIDE_BY_SIDE_KEY, true);
  const [wordWrap, showWordWrap] = useStoredFlag(WORD_WRAP_KEY, false);
  return { sideBySide, showSideBySide, wordWrap, showWordWrap };
}
