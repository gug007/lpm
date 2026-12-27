import { useState } from "react";
import { providerMeta } from "../agentStatus";
import type { SendTargetMode } from "../components/SendToTerminalModal";
import type { SendPrompt } from "../components/SendPromptPreview";
import { buildTerminalPayload, toastUploadFailed } from "../composerPayload";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import type { SendTargetRow } from "../sendTargets";
import { openSentTarget, sentToastText, startPromptInNewTab } from "../sendToNewTab";
import { deliverToTab, missedTabsText, sentToTabsText } from "../sendToTabs";
import { deliverPromptDraft } from "../store/composerDrafts";
import { readFreshChanges } from "../sendLater/freshChanges";
import { recordMessage } from "../store/messageHistory";
import type { ForkedTab } from "./terminals/types";

/** The prompt in the box, with the images whose chips are still in it. */
export interface HeldPrompt {
  id: string;
  text: string;
  images: Record<string, string>;
  draftId?: string;
  // The to-do it came from, while that one still waits.
  todoId?: string;
}

export interface SendElsewhereProps {
  projectName: string;
  terminalId: string;
  cwd: string;
  // Takes hold of the prompt for a send. Null when there is none, or it is on its way already.
  hold: () => HeldPrompt | null;
  letGo: (id: string) => void;
  // Clears it from the box once it has landed. `to` is the tab its to-do goes with.
  retire: (prompt: HeldPrompt, to?: { row: SendTargetRow; mode: SendTargetMode }) => void;
  // Keeps it for ↑ here, wherever it ran.
  remember: (text: string, images: Record<string, string>) => void;
  // Opens a fork that starts with this prompt. Null when it couldn't.
  fork: (prompt: string | string[]) => Promise<ForkedTab | null | void> | void;
}

// Hands the prompt to a tab somewhere else — another tab here, or one in
// another open project — or to several, or to a fork of this conversation, and
// retires it here exactly as a send does. "send" runs it there straight away;
// "move" parks it in that tab's input to be edited and sent by hand. The prompt
// is only cleared once it has actually landed, so a target that refuses input
// keeps it here to try again.
export function useSendElsewhere({
  projectName,
  terminalId,
  cwd,
  hold,
  letGo,
  retire,
  remember,
  fork,
}: SendElsewhereProps) {
  const [target, setTarget] = useState<SendPrompt | null>(null);
  const [busy, setBusy] = useState(false);

  const withHeld = async (run: (prompt: HeldPrompt) => Promise<void>) => {
    const prompt = hold();
    if (!prompt) return;
    setBusy(true);
    try {
      await run({ ...prompt, text: await readFreshChanges(prompt.text, cwd) });
    } finally {
      letGo(prompt.id);
      setBusy(false);
    }
  };

  const file = (row: SendTargetRow, { text, images }: HeldPrompt, draftId?: string) =>
    recordMessage({ text, projectName: row.projectName, terminalId: row.historyKey, terminalLabel: row.label, images, draftId });

  const toTab = (row: SendTargetRow, mode: SendTargetMode) =>
    withHeld(async (prompt) => {
      const { text, images, draftId, todoId } = prompt;
      if (row.offHost && Object.keys(images).length > 0) {
        toast.error(`Images can't be sent to a tab on ${MACHINE.anotherMachine}.`);
        return;
      }
      if (row.launch) {
        startPromptInNewTab(row.projectName, { ...row.launch, todoId }, text, images);
        remember(text, images);
        // The new tab has no key yet, so only a draft, which is no longer one, is filed.
        const terminalLabel = providerMeta(row.launch.agent).short;
        if (draftId) recordMessage({ text, projectName: row.projectName, terminalId: "", terminalLabel, images, draftId });
      } else if (mode === "move") {
        deliverPromptDraft(row.terminalId, row.historyKey, text, images, { todoId, draftId });
      } else {
        const done = await deliverToTab(row, text, images);
        if (!done.ok) {
          if (done.why) toast.error(done.why);
          return;
        }
        // It was typed here, so ↑ still brings it back here — but it RAN over
        // there, so durable history files it against that tab.
        remember(text, images);
        file(row, prompt, draftId);
      }
      retire(prompt, { row, mode });
      setTarget(null);
      toast.success(sentToastText(row, mode), { action: { label: "Open", onClick: () => openSentTarget(row) } });
    });

  const toTabs = (rows: SendTargetRow[]) => {
    if (rows.length === 1) return toTab(rows[0], "send");
    return withHeld(async (prompt) => {
      const { text, images, draftId } = prompt;
      const done = await Promise.all(rows.map((row) => deliverToTab(row, text, images)));
      const sent = done.filter((d) => d.ok).map((d) => d.row);
      const all = sent.length === rows.length;
      if (sent.length > 0) remember(text, images);
      sent.forEach((row, i) => file(row, prompt, all && i === 0 ? draftId : undefined));
      setTarget(null);
      if (!all) {
        const { title, description } = missedTabsText(done);
        toast.error(title, { description });
        return;
      }
      retire(prompt, { row: sent[0], mode: "send" });
      toast.success(sentToTabsText(sent.length));
    });
  };

  const toFork = () =>
    withHeld(async (prompt) => {
      const { text, images, draftId } = prompt;
      const payload = await buildTerminalPayload(terminalId, text, images).catch(toastUploadFailed);
      if (payload === null) return;
      const forked = await fork(payload);
      if (forked === null) return;
      remember(text, images);
      if (!forked) {
        retire(prompt);
        return;
      }
      const row = { ...forked, projectName, projectLabel: projectName, terminalId: forked.id, emoji: "", offHost: false };
      file(row, prompt, draftId);
      retire(prompt, { row, mode: "send" });
    });

  return { target, open: setTarget, close: () => setTarget(null), busy, toTab, toTabs, toFork };
}
