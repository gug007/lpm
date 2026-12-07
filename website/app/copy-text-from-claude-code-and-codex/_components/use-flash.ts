"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const FLASH_MS = 1600;

// Which button just copied, for as long as its check mark shows.
export function useFlash(): [string | null, (id: string) => void] {
  const [shown, setShown] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = useCallback((id: string) => {
    setShown(id);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(null), FLASH_MS);
  }, []);
  return [shown, flash];
}
