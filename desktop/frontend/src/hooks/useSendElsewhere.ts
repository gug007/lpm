import { useState } from "react";
import { providerMeta } from "../agentStatus";
import type { SendTargetMode } from "../components/SendToTerminalModal";
import type { SendPrompt } from "../components/SendPromptPreview";
import { buildTerminalPayload, toastUploadFailed } from "../composerPayload";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import type { SendTargetRow } from "../sendTargets";
import { detectAICLI } from "../slashCommands";
import { openSentTarget, sentToastText, startPromptInNewTab } from "../sendToNewTab";
import { deliverToTab, missedTabsText, sentToTabsText } from "../sendToTabs";
import { deliverPromptDraft } from "../store/composerDrafts";
import { readFreshChanges } from "../sendLater/freshChanges";
import { recordMessage } from "../store/messageHistory";
import { terminalTarget } from "../store/terminalTargets";
import type { AICLI } from "../types";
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
  // The agent running here, null for a plain terminal.
  cli: AICLI | null;
  cwd: string;
  // Takes hold of the prompt for a send. Null when there is none, or it is on its way already.
  hold: () => HeldPrompt | null;
  letGo: (id: string) => void;
  // One of the user's lpm skills as `cli` is to get it, or as its prompt without one; any
  // other text as it is. Null when it can't go yet.
  ready: (prompt: HeldPrompt, cli?: AICLI) => Promise<string | null>;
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
  cli,
  cwd,
  hold,
  letGo,
  ready,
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

  // The prompt as it goes to `row`. Another project may not have the skill, so its
  // agents get the skill's prompt. A plain terminal gets what was typed, and so does a
  // prompt box here, whose own Send works it out.
  const textFor = async (row: SendTargetRow, prompt: HeldPrompt, mode: SendTargetMode): Promise<string | null> => {
    const target = row.launch ? null : terminalTarget(row.terminalId);
    const agent = row.launch?.agent ?? (target?.ended ? undefined : target?.agent);
    const here = row.projectName === projectName;
    if (!agent || (here && !row.launch && mode === "move")) return prompt.text;
    return ready(prompt, here ? (detectAICLI(agent) ?? undefined) : undefined);
  };

  const file = (row: SendTargetRow, text: string, { images }: HeldPrompt, draftId?: string) =>
    recordMessage({ text, projectName: row.projectName, terminalId: row.historyKey, terminalLabel: row.label, images, draftId });

  const toTab = (row: SendTargetRow, mode: SendTargetMode) =>
    withHeld(async (prompt) => {
      const { images, draftId, todoId } = prompt;
      if (row.offHost && Object.keys(images).length > 0) {
        toast.error(`Images can't be sent to a tab on ${MACHINE.anotherMachine}.`);
        return;
      }
      const text = await textFor(row, prompt, mode);
      if (text === null) return;
      if (row.launch) {
        startPromptInNewTab(row.projectName, { ...row.launch, todoId }, text, images);
        remember(prompt.text, images);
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
        remember(prompt.text, images);
        file(row, text, prompt, draftId);
      }
      retire(prompt, { row, mode });
      setTarget(null);
      toast.success(sentToastText(row, mode), { action: { label: "Open", onClick: () => openSentTarget(row) } });
    });

  const toTabs = (rows: SendTargetRow[]) => {
    if (rows.length === 1) return toTab(rows[0], "send");
    return withHeld(async (prompt) => {
      const { images, draftId } = prompt;
      const texts = new Map<SendTargetRow, string>();
      for (const row of rows) {
        const text = await textFor(row, prompt, "send");
        if (text === null) return;
        texts.set(row, text);
      }
      const done = await Promise.all(rows.map((row) => deliverToTab(row, texts.get(row)!, images)));
      const sent = done.filter((d) => d.ok).map((d) => d.row);
      const all = sent.length === rows.length;
      if (sent.length > 0) remember(prompt.text, images);
      sent.forEach((row, i) => file(row, texts.get(row)!, prompt, all && i === 0 ? draftId : undefined));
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
      const { images, draftId } = prompt;
      const text = cli ? await ready(prompt, cli) : prompt.text;
      if (text === null) return;
      const payload = await buildTerminalPayload(terminalId, text, images).catch(toastUploadFailed);
      if (payload === null) return;
      const forked = await fork(payload);
      if (forked === null) return;
      remember(prompt.text, images);
      if (!forked) {
        retire(prompt);
        return;
      }
      const row = { ...forked, projectName, projectLabel: projectName, terminalId: forked.id, emoji: "", offHost: false };
      file(row, text, prompt, draftId);
      retire(prompt, { row, mode: "send" });
    });

  return { target, open: setTarget, close: () => setTarget(null), busy, toTab, toTabs, toFork };
}
