import { hasPrimaryMod } from "../keyEvents";
import { useEventListener } from "./useEventListener";

const TYPING = new Set(["INPUT", "TEXTAREA"]);

// ⌘C (Ctrl+C) in a full-window viewer copies what it shows, unless words are
// selected or being typed, which it copies as anywhere.
export function useCopyKey(copy: () => void, enabled: boolean) {
  useEventListener(
    "keydown",
    (e) => {
      if (e.key.toLowerCase() !== "c" || !hasPrimaryMod(e) || e.shiftKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && (TYPING.has(e.target.tagName) || e.target.isContentEditable)) return;
      if (!(window.getSelection()?.isCollapsed ?? true)) return;
      e.preventDefault();
      e.stopPropagation();
      copy();
    },
    window,
    enabled,
    true,
  );
}
