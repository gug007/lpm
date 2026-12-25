import { useRef, useState } from "react";

// Where they were going. `saved` is what Save wrote on the way there, or null
// when nothing was saved: a clean editor, or an edit let go.
type Next<T> = (saved: T | null) => void;

interface UnsavedGuardArgs<T> {
  dirty: boolean;
  // Writes the edit and answers with what it wrote, or null when it's still an
  // edit: the save failed, or more was typed meanwhile.
  save: () => Promise<T | null>;
  // Anything Save asks of its own first; false leaves the edit as it is.
  ready?: () => Promise<boolean>;
}

// Leaving an edit that isn't saved, in the Skills tab: it asks, and Save goes on
// to where they were going only once the edit is saved.
export function useUnsavedGuard<T>({ dirty, save, ready }: UnsavedGuardArgs<T>) {
  const [asked, setAsked] = useState<{ next: Next<T> } | null>(null);
  const [saving, setSaving] = useState(false);
  const going = useRef<Next<T> | null>(null);

  const write = async () => {
    let saved: T | null = null;
    if (!ready || (await ready())) {
      setSaving(true);
      try {
        saved = await save();
      } finally {
        setSaving(false);
      }
    }
    const next = going.current;
    going.current = null;
    if (saved && next) next(saved);
  };

  return {
    asking: asked !== null,
    saving,
    save: () => void write(),
    leave: (next: Next<T>) => {
      if (saving) going.current = next;
      else if (dirty) setAsked({ next });
      else next(null);
    },
    cancel: () => setAsked(null),
    discard: () => {
      setAsked(null);
      asked?.next(null);
    },
    saveAndLeave: () => {
      going.current = asked?.next ?? null;
      setAsked(null);
      void write();
    },
  };
}
