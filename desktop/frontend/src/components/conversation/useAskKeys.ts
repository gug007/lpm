import { useRef, type KeyboardEvent } from "react";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";
import type { FormAction } from "../../agentDialogForm";
import { isMoving } from "../../agentDialogMoves";
import { settledAgentDialog } from "../../agentDialogScreen";
import { askKey } from "../../conversation/askKeys";

interface AskKeyActions {
  /** Answers `from`, and says whether that ended the question. */
  pick: (option: AgentDialogOption, from: AgentDialog) => Promise<boolean>;
  act: (action: FormAction) => Promise<void>;
  note: () => void;
  changed: () => void;
}

/** The keys a question's card takes, as the terminal would: one at a time, in the
 *  order pressed, an answer only once the arrows before it moved the highlight, and none
 *  after the one that ends the question. */
export function useAskKeys(terminalId: string, dialog: AgentDialog | null, on: AskKeyActions) {
  const line = useRef({ keys: 0, question: 0, last: Promise.resolve() });

  return (e: KeyboardEvent<HTMLElement>) => {
    if (!dialog) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if ((e.key === " " || e.key === "Enter") && e.target instanceof HTMLButtonElement) return;
    const { shiftKey, metaKey, ctrlKey, altKey } = e;
    const pressed = { key: e.key, shiftKey, metaKey, ctrlKey, altKey };
    const key = askKey(pressed, dialog);
    const moving = line.current.keys > 0 || isMoving(terminalId);
    const answers = (e.key === "Enter" || e.key === " ") && !metaKey && !ctrlKey && !altKey;
    if (!key && !(moving && answers)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat && !(key && "form" in key && key.form.kind === "move")) return;

    const { current } = line;
    const { question } = current;
    const press = async () => {
      if (question !== current.question) return;
      if (key && "form" in key) return on.act(key.form);
      if (key && "note" in key) return on.note();
      const now = await settledAgentDialog(terminalId, dialog);
      if (!now) return on.changed();
      const answer = now === dialog ? key : askKey(pressed, now);
      if (answer && "pick" in answer && (await on.pick(answer.pick, now))) current.question += 1;
    };
    current.keys += 1;
    current.last = current.last.then(press).finally(() => {
      current.keys -= 1;
    });
  };
}
