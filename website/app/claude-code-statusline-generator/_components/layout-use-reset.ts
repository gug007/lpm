"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

const UNDO_MS = 8000;

export function useReset<T>(value: T, setValue: Dispatch<SetStateAction<T>>, defaults: T) {
  const [saved, setSaved] = useState<{ before: T } | null>(null);
  const canUndo = saved !== null && value === defaults;

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [saved]);

  const reset = () => {
    setSaved({ before: value });
    setValue(() => defaults);
  };

  const undo = () => {
    if (!saved) return;
    setValue(() => saved.before);
    setSaved(null);
  };

  return { canUndo, reset, undo };
}
