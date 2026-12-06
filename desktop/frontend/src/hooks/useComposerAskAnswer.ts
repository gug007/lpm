import { useCallback, useEffect, useRef } from "react";
import { sameDialog } from "../agentDialog";
import { readAgentDialog, useAgentDialog, writeAgentDialog } from "../agentDialogScreen";
import { toast } from "../notifications/toast";
import { clearAskAnswer, useAskAnswer } from "../store/askAnswer";
import { hasComposerText, insertComposerText } from "../store/composerDrafts";

type Build = (text: string, images: Record<string, string>) => Promise<string | string[]>;

/** What the message box says while it writes an answer to `option`. */
export function askAnswerPlaceholder(agent: string | null | undefined, plan: boolean, ticks: boolean): string {
  if (plan) return `Tell ${agent || "the agent"} what to change…`;
  return ticks ? "Add your own choice…" : "Type your own answer…";
}

// A terminal's message box writing the answer to a question's text box (see
// store/askAnswer.ts): it starts from what the box already holds, ends when
// the question leaves the screen or the box goes, and `send` writes the
// message into the question in place of sending it as a prompt. A picture goes
// as its file's path, as it does in a prompt.
export function useComposerAskAnswer(terminalId: string, historyKey: string, build: Build) {
  const target = useAskAnswer((s) => s.targets[terminalId] ?? null);
  const dialog = useAgentDialog(target ? terminalId : null);

  useEffect(() => {
    if (target && !sameDialog(dialog ?? readAgentDialog(terminalId), target.dialog)) clearAskAnswer(terminalId);
  }, [target, dialog, terminalId]);
  useEffect(() => () => clearAskAnswer(terminalId), [terminalId]);

  const started = useRef<typeof target>(null);
  useEffect(() => {
    if (!target || started.current === target) return;
    started.current = target;
    const held = target.option.text;
    if (held && !hasComposerText(terminalId, historyKey)) insertComposerText(terminalId, historyKey, held);
  }, [target, terminalId, historyKey]);

  const latest = useRef(build);
  latest.current = build;
  const send = useCallback(
    async (text: string, images: Record<string, string>, approve: boolean): Promise<boolean> => {
      const now = useAskAnswer.getState().targets[terminalId];
      if (!now) return false;
      try {
        const payload = await latest.current(text, images);
        const line = typeof payload === "string" ? payload : payload.join("");
        const result = await writeAgentDialog(terminalId, now.dialog, now.option, line, approve);
        clearAskAnswer(terminalId);
        if (result === "sent") return true;
        toast.error("The question changed on screen. Look at it again.");
      } catch (err) {
        toast.error(`Couldn't answer: ${String(err)}`);
      }
      return false;
    },
    [terminalId],
  );
  const cancel = useCallback(() => clearAskAnswer(terminalId), [terminalId]);

  return { target, send, cancel };
}
