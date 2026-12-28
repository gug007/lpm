import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import type { FormAction } from "../agentDialogForm";
import { isSandboxAsk } from "../agentDialogSandbox";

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
 *  ↑/↓ move the highlight, Space ticks the highlighted box, n writes a preview's note and Esc cancels. */
export function askKey(e: Pressed, dialog: AgentDialog): AskKey {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  // It has no highlight to move, and Esc would stop the agent's turn.
  if (isSandboxAsk(dialog)) return pickOf(dialog.options.find((o) => o.key === e.key));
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
    case " ":
      return pickOf(dialog.options.find((option) => option.selected && option.checked !== undefined));
    case "Enter":
      return pickOf(dialog.options.find((option) => option.selected) ?? (dialog.submit?.selected ? dialog.submit : undefined));
  }
  return pickOf(/^\d$/.test(e.key) ? dialog.options.find((o) => o.key === e.key) : undefined);
}

const pickOf = (option: AgentDialogOption | undefined): AskKey => (option ? { pick: option } : null);
