import { useRef, useState } from "react";
import { isMac } from "../../platform";
import type { Todo } from "../../todos";

interface ClickMods {
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

// The to-dos picked together, by ⌘-click (Ctrl-click off macOS) one at a time
// or ⇧-click for a run of them, in the order the list shows them.
export function useTodoPicks(shown: Todo[]) {
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());
  const anchor = useRef<string | null>(null);

  // Only the ones still listed: one ticked away or run elsewhere drops out.
  const picked = shown.filter((t) => ids.has(t.id));

  // True when the click picked rather than opened.
  const click = (todo: Todo, e: ClickMods): boolean => {
    const toggle = isMac ? e.metaKey : e.ctrlKey;
    if (e.shiftKey && anchor.current) {
      const a = shown.findIndex((t) => t.id === anchor.current);
      const b = shown.findIndex((t) => t.id === todo.id);
      if (a >= 0 && b >= 0) {
        const run = shown.slice(Math.min(a, b), Math.max(a, b) + 1).map((t) => t.id);
        setIds((prev) => new Set([...prev, ...run]));
        return true;
      }
    }
    if (toggle || e.shiftKey) {
      anchor.current = todo.id;
      setIds((prev) => {
        const next = new Set(prev);
        if (next.has(todo.id)) next.delete(todo.id);
        else next.add(todo.id);
        return next;
      });
      return true;
    }
    anchor.current = todo.id;
    if (picked.length > 0) setIds(new Set());
    return false;
  };

  const clear = () => {
    anchor.current = null;
    setIds(new Set());
  };

  return { picked, isPicked: (id: string) => ids.has(id), click, clear };
}
