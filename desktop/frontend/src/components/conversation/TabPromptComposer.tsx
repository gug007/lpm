import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { EMPTY_PICK, switchableCLI } from "../../agentModelSwitch";
import type { AgentSessionRef } from "../../agentSession";
import { buildTerminalPayload, toastUploadFailed } from "../../composerPayload";
import type { ComposerValue } from "../../composerValue";
import { typedMessage } from "../../conversation/agentsTray";
import { heldBySwitch, useAgentModelSwitch } from "../../hooks/useAgentModelSwitch";
import { noteSentPrompt } from "../../hooks/useAgentStop";
import { terminalFontSizeOf } from "../../hooks/useTerminalFontSize";
import { isImeComposing } from "../../imeComposing";
import { toast } from "../../notifications/toast";
import { isMac } from "../../platform";
import { DRAFT_FAILED, fileDraft, queueWhenDone } from "../../sendLater/actions";
import { whenDoneCopy } from "../../sendLater/status";
import { useAgentModelName, useAgentModelPicks } from "../../store/agentModelPicks";
import { recordMessage } from "../../store/messageHistory";
import { useSettingsStore } from "../../store/settings";
import { sendToTerminal } from "../../store/terminalTargets";
import { ComposerModelButton } from "../ComposerModelButton";
import { InputComposer } from "../InputComposer";
import { SendSplitButton } from "../SendSplitButton";
import { composerFontSize } from "../terminal-utils";
import type { PromptEdit } from "./conversationScope";

// The tab a prompt edited in its place goes to. What changes while the
// conversation shows is read when it's needed.
export interface PromptComposerTab {
  terminalId: string;
  historyKey: string;
  projectName: string;
  cwd: string;
  label: () => string;
  session: () => AgentSessionRef;
  /** True, and said, when the tab's agent isn't there to take a prompt. */
  agentAway: () => boolean;
}

type Hand = (text: string, images: Record<string, string>) => Promise<boolean>;

// The terminal input, drawn in a sent prompt's place and holding it: the same
// field, tools, model and Send. Sent, it goes to the tab as the input's Send
// does, once the edit's `before` has gone back to before the prompt it replaces.
export function TabPromptComposer({ edit, tab }: { edit: PromptEdit; tab: PromptComposerTab }) {
  const { terminalId, historyKey, projectName, cwd } = tab;
  const session = tab.session();
  const [value, setValue] = useState(edit.seed);
  const [busy, setBusy] = useState(false);
  const fontSize = useSettingsStore((s) => composerFontSize(terminalFontSizeOf(s.terminalFontSize)));
  const cli = switchableCLI(session.provider);
  const pick = useAgentModelPicks((s) => s.byTerminal[terminalId]) ?? EMPTY_PICK;
  const modelName = useAgentModelName(terminalId, pick.model);
  const modelSwitch = useAgentModelSwitch({
    terminalId,
    projectName,
    cli,
    session,
    submit: (text) => sendToTerminal(projectName, terminalId, text),
  });
  const latest = useRef(edit);
  latest.current = edit;
  const change = useCallback((next: ComposerValue) => {
    setValue(next);
    latest.current.onChange(next);
  }, []);
  const copy = whenDoneCopy(session.provider, tab.label());

  const hand = async (go: Hand) => {
    if (busy || value.pending || !value.text.trim()) return;
    setBusy(true);
    const images = Object.fromEntries(value.images.map((image) => [image.token, image.path]));
    let gone = false;
    try {
      gone = await go(value.text, images);
    } finally {
      if (!gone) setBusy(false);
    }
    if (gone) edit.onDone();
  };

  const sendAs = (now: boolean): Hand => async (text, images) => {
    if (heldBySwitch(terminalId)) return false;
    if (tab.agentAway()) return false;
    const payload = await buildTerminalPayload(terminalId, text, images).catch(toastUploadFailed);
    if (payload === null) return false;
    if (edit.before && !(await edit.before())) return false;
    if (!sendToTerminal(projectName, terminalId, payload, now)) {
      toast.error("Couldn't send it: the terminal isn't running");
      return false;
    }
    recordMessage({ text: typedMessage(text), projectName, terminalId: historyKey, terminalLabel: tab.label(), images });
    noteSentPrompt(terminalId, { text, images });
    return true;
  };
  const send = sendAs(false);

  // Queued, it would go in at the chat's end: one that takes a sent prompt's
  // place isn't offered it.
  const whenDone: Hand | undefined = edit.before
    ? undefined
    : (text, images) =>
        queueWhenDone(
          { projectName, historyKey, terminalLabel: tab.label(), agent: session.provider, text, images },
          copy.queued,
        );

  const keepAsDraft: Hand = async (text, images) => {
    try {
      const announce = await fileDraft({ projectName, historyKey, terminalLabel: tab.label(), text, images });
      announce();
      return true;
    } catch {
      toast.error(DRAFT_FAILED);
      return false;
    }
  };

  // The input's own chords, ahead of the field's ↵: ⌘↵ keeps the prompt as a
  // draft, ⌃↵ on macOS has Claude read it right away, and ⌥⇧↵ sends it once the
  // agent is done. ⌥↵ asks the input for Send later, which isn't offered here, so it
  // sends nothing.
  const onKeyDownCapture = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || isImeComposing(e) || !(e.target instanceof HTMLElement && e.target.isContentEditable)) return;
    const chord = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey;
    if (!chord && !(e.altKey && !e.metaKey && !e.ctrlKey)) return;
    e.preventDefault();
    e.stopPropagation();
    if (chord) void hand(isMac && !e.metaKey ? sendAs(true) : keepAsDraft);
    else if (e.shiftKey && whenDone) void hand(whenDone);
  };

  return (
    <div onKeyDownCapture={onKeyDownCapture} className="composer-terminal-surface w-full">
      <InputComposer
        tone="terminal-input"
        defaultValue={edit.seed}
        autoFocus={edit.fresh}
        onChange={change}
        onSubmit={() => void hand(send)}
        fontSize={fontSize}
        placeholder={`Send to ${tab.label()}`}
        history={{ terminalId: historyKey, projectName, terminalLabel: tab.label() }}
        aiCwd={cwd}
        memory={{ project: projectName, agent: session.provider }}
        aside={
          cli && (
            <ComposerModelButton
              cli={cli}
              pick={pick}
              name={cli === "claude" ? modelName : ""}
              applying={modelSwitch.applying}
              onOpen={modelSwitch.refresh}
              machine={modelSwitch.machine}
              onPick={modelSwitch.apply}
            />
          )
        }
        footer={
          <SendSplitButton
            disabled={!value.text.trim() || value.pending}
            busy={busy}
            onSend={() => void hand(send)}
            onSaveDraft={() => void hand(keepAsDraft)}
            sendWhenDone={whenDone && { run: () => void hand(whenDone), hint: copy.hint }}
          />
        }
      />
    </div>
  );
}
