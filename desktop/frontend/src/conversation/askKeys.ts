import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import type { FormAction } from "../agentDialogForm";

export type AskKey = { pick: AgentDialogOption } | { form: FormAction } | { note: true } | null;

interface Pressed {
  key: string;
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
}

/** What a key pressed on the question card does, as it would in the terminal:
 *  a number or Enter answers, Tab and ←/→ move between a form's questions, Tab
 *  presses a pick-many question's Submit,
 *  ↑/↓ move the highlight, n writes a preview's note and Esc cancels. */
export function askKey(e: Pressed, dialog: AgentDialog): AskKey {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  const form = !!dialog.tabs;
  switch (e.key) {
    case "Tab":
      if (form) return { form: { kind: "step", by: e.shiftKey ? -1 : 1 } };
      return dialog.submit && !e.shiftKey ? { pick: dialog.submit } : null;
    case "ArrowRight":
    case "ArrowLeft":
      return form ? { form: { kind: "step", by: e.key === "ArrowRight" ? 1 : -1 } } : null;
    case "ArrowDown":
    case "ArrowUp":
      return { form: { kind: "move", by: e.key === "ArrowDown" ? 1 : -1 } };
    case "Escape":
      return { form: { kind: "cancel" } };
    case "n":
      return dialog.note !== undefined ? { note: true } : null;
    case "Enter": {
      const on = dialog.options.find((option) => option.selected) ?? (dialog.submit?.selected ? dialog.submit : undefined);
      return on ? { pick: on } : null;
    }
  }
  const option = /^\d$/.test(e.key) ? dialog.options.find((o) => o.key === e.key) : undefined;
  return option ? { pick: option } : null;
}
