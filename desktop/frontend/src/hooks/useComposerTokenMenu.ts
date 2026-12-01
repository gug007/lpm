import { useCallback, useState, type KeyboardEvent, type RefObject } from "react";
import { lineBeforeCaret, replaceMentionFragmentWith } from "../components/composerEditor";
import { isImeComposing } from "../imeComposing";
import { MENTION_TRIGGER, type MentionItem } from "../mentions";

// A menu a host opens from "@" typed in an InputComposer, the way the
// terminal's composer opens its mentions: what matches the word after "@",
// and what picking one does. The typed "@word" goes once one is picked.
export interface ComposerTokenMenu {
  items: (query: string) => MentionItem[];
  onPick: (item: MentionItem) => void;
}

interface Open {
  items: MentionItem[];
  index: number;
  rect: DOMRect;
}

function caretRect(editor: HTMLElement): DOMRect {
  const sel = window.getSelection();
  const caret = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).getBoundingClientRect() : null;
  return caret && caret.height > 0 ? caret : editor.getBoundingClientRect();
}

export function useComposerTokenMenu(editorRef: RefObject<HTMLDivElement | null>, menu: ComposerTokenMenu | undefined) {
  const [open, setOpen] = useState<Open | null>(null);

  const update = useCallback(() => {
    const editor = editorRef.current;
    const line = editor && menu ? lineBeforeCaret(editor) : null;
    const match = line !== null ? MENTION_TRIGGER.exec(line) : null;
    const items = match && menu ? menu.items(match[1]) : [];
    if (!editor || items.length === 0) {
      setOpen(null);
      return;
    }
    setOpen({ items, index: 0, rect: caretRect(editor) });
  }, [editorRef, menu]);

  const pick = useCallback(
    (item: MentionItem) => {
      const editor = editorRef.current;
      if (editor) replaceMentionFragmentWith(editor, "");
      setOpen(null);
      menu?.onPick(item);
    },
    [editorRef, menu],
  );

  // The menu's own keys while it's open; true when one was taken.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): boolean => {
    if (!open || isImeComposing(e)) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setOpen({ ...open, index: (open.index + step + open.items.length) % open.items.length });
      return true;
    }
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
      e.preventDefault();
      pick(open.items[open.index]);
      return true;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(null);
      return true;
    }
    return false;
  };

  return {
    open,
    update,
    pick,
    onKeyDown,
    close: () => setOpen(null),
    hover: (index: number) => setOpen((o) => (o ? { ...o, index } : o)),
  };
}
