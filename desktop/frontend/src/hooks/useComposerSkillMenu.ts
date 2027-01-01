import { useCallback, useEffect, useState, type KeyboardEvent, type RefObject } from "react";
import { caretEdges, caretRect, replaceSlashFragment, textBeforeCaret } from "../components/composerEditor";
import { isImeComposing } from "../imeComposing";
import { filterSlashCommands, hintCommandAt, slashFragmentAt, type SlashCommand } from "../slashCommands";

// The user's skills in an InputComposer whose prompt may be one: a "/" that
// starts it lists them, and the one picked is written in as "/name ".
export interface ComposerSkills {
  commands: SlashCommand[];
  onManage?: () => void;
}

interface Open {
  items: SlashCommand[];
  index: number;
  rect: DOMRect;
}

interface Hint {
  text: string;
  left: number;
  top: number;
  height: number;
}

// Only a prompt that is the skill's call as a whole gets filled in, which is
// how Codex reads its own.
const AT_START = "codex";

const NONE: SlashCommand[] = [];

export function useComposerSkillMenu(
  editorRef: RefObject<HTMLDivElement | null>,
  skills: ComposerSkills | undefined,
  onPicked: () => void,
) {
  const [open, setOpen] = useState<Open | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const commands = skills?.commands ?? NONE;

  const isSkill = useCallback(
    (name: string) => commands.some((c) => c.name === name.toLowerCase()),
    [commands],
  );

  const update = useCallback(() => {
    const editor = editorRef.current;
    const before = editor && commands.length > 0 ? textBeforeCaret(editor) : null;
    if (!editor || before === null) {
      setOpen(null);
      setHint(null);
      return;
    }
    const typed = slashFragmentAt(AT_START, before);
    const items = typed === null ? NONE : filterSlashCommands(commands, typed);
    setOpen(items.length > 0 ? { items, index: 0, rect: caretRect(editor) } : null);

    const called = hintCommandAt(AT_START, before)?.toLowerCase();
    const text = commands.find((c) => c.name === called)?.argumentHint;
    if (!text || !caretEdges(editor).atEnd) {
      setHint(null);
      return;
    }
    const caret = caretRect(editor);
    const box = editor.getBoundingClientRect();
    setHint({ text, left: caret.left - box.left, top: caret.top - box.top, height: caret.height });
  }, [editorRef, commands]);

  const close = useCallback(() => {
    setOpen(null);
    setHint(null);
  }, []);

  // Skills that arrive, or change, while "/" is already typed.
  useEffect(() => {
    if (document.activeElement === editorRef.current) update();
  }, [editorRef, update]);

  const pick = (command: SlashCommand) => {
    const editor = editorRef.current;
    setOpen(null);
    if (!editor || !replaceSlashFragment(editor, command.name)) return;
    onPicked();
    editor.focus();
    update();
  };

  // The menu's own keys while it's open; true when one was taken.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): boolean => {
    if (!open || isImeComposing(e)) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setOpen({ ...open, index: Math.min(open.items.length - 1, Math.max(0, open.index + step)) });
      return true;
    }
    if ((e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) || e.key === "Tab") {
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
    hint,
    isSkill,
    update,
    pick,
    onKeyDown,
    close,
    hover: (index: number) => setOpen((o) => (o ? { ...o, index } : o)),
  };
}
