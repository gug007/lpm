import { useCallback, useEffect, useRef } from "react";
import { readAgentDialog, useAgentDialog, writeAgentDialog } from "../agentDialogScreen";
import { stillAnswers } from "../agentDialogTicks";
import { asWritten, forgetOwnAnswers, noteOwnAnswer } from "../conversation/ownAnswer";
import { toast } from "../notifications/toast";
import { clearAskAnswer, dropAskAnswer, settleAskAnswer, useAskAnswer } from "../store/askAnswer";
import { hasComposerText, insertComposerText } from "../store/composerDrafts";

type Build = (text: string, images: Record<string, string>) => Promise<string | string[]>;

// A terminal's message box writing the answer to a question's text box (see
// store/askAnswer.ts): it starts from what the box already holds, ends when
// the question leaves the screen or the box goes, and `send` writes the
// message into the question in place of sending it as a prompt. A picture goes
// as its file's path, as it does in a prompt.
export function useComposerAskAnswer(terminalId: string, historyKey: string, build: Build) {
  const target = useAskAnswer((s) => s.targets[terminalId] ?? null);
  const dialog = useAgentDialog(target ? terminalId : null);

  useEffect(() => {
    if (!target) return;
    const now = dialog ?? readAgentDialog(terminalId);
    if (!now || !stillAnswers(now, target.dialog, target.option)) clearAskAnswer(terminalId);
  }, [target, dialog, terminalId]);
  useEffect(
    () => () => {
      dropAskAnswer(terminalId);
      forgetOwnAnswers(terminalId);
    },
    [terminalId],
  );

  const started = useRef<typeof target>(null);
  useEffect(() => {
    if (!target || started.current === target) return;
    started.current = target;
    const held = target.option.text;
    if (!held || hasComposerText(terminalId, historyKey)) return;
    const { text, images } = asWritten(terminalId, held);
    insertComposerText(terminalId, historyKey, text, false, images);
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
        if (result === "sent") {
          noteOwnAnswer(terminalId, { question: now.dialog.question, written: { text, images }, typed: line, historyKey });
          settleAskAnswer(terminalId, now);
          return true;
        }
        clearAskAnswer(terminalId);
        toast.error("The question changed on screen. Look at it again.");
      } catch (err) {
        toast.error(`Couldn't answer: ${String(err)}`);
      }
      return false;
    },
    [terminalId, historyKey],
  );
  const cancel = useCallback(() => clearAskAnswer(terminalId), [terminalId]);

  return { target, send, cancel };
}
