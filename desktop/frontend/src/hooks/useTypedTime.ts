import { useCallback, useEffect, useRef, useState } from "react";
import { readTyped, type TypedTime } from "../sendLater/typedTime";

// How long typing stops before the words are read: a half-typed "tomo" isn't a
// mistake yet.
const PAUSE_MS = 600;

export interface TypedTimeField {
  // What is typed; null while the time shows as text, with no field open.
  text: string | null;
  // The words name no time, and nothing may go by the time picked before them.
  unreadable: boolean;
  // The moment the words name, once typing paused.
  seen: number | null;
  open: () => void;
  change: (text: string) => void;
  close: () => void;
  // What the field holds, closing it: null for nothing typed. False keeps it
  // open, with words that can't be read.
  take: () => TypedTime | null | false;
  // The field was left, or ↵ pressed in it: true once it's closed, its time applied.
  leave: () => boolean;
}

// The field a time is typed into. Words that can't be read keep it open until
// they are fixed, emptied, or another time is picked.
export function useTypedTime(limitAt: number | null, apply: (typed: TypedTime) => void): TypedTimeField {
  const [text, setText] = useState<string | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [seen, setSeen] = useState<number | null>(null);
  // Closing moves the focus, whose blur reads the field before the next render.
  const words = useRef<string | null>(null);

  const put = useCallback((next: string | null) => {
    words.current = next;
    setText(next);
    if (next?.trim()) return;
    setUnreadable(false);
    setSeen(null);
  }, []);

  const look = useCallback(
    (typed: string) => {
      const read = readTyped(typed, limitAt, Date.now());
      setUnreadable(read === null);
      setSeen(read?.at ?? null);
      return read;
    },
    [limitAt],
  );

  useEffect(() => {
    if (!text?.trim()) return;
    const timer = window.setTimeout(() => look(text), PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [text, look]);

  const change = (next: string) => {
    put(next);
    if (unreadable && next.trim() && readTyped(next, limitAt, Date.now())) look(next);
  };

  const close = useCallback(() => put(null), [put]);

  const take = () => {
    const typed = words.current;
    const read = typed?.trim() ? look(typed) : undefined;
    if (read === null) return false;
    close();
    return read ?? null;
  };

  const leave = () => {
    const typed = take();
    if (typed) apply(typed);
    return typed !== false;
  };

  return { text, unreadable, seen, open: useCallback(() => put(""), [put]), change, close, take, leave };
}
