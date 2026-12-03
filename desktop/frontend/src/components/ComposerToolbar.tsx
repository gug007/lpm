import type { RefObject } from "react";
import type { AnswerKind } from "../answerKind";
import type { ComposerAnswerTools } from "../hooks/useComposerAnswer";
import { useComposerToolbar } from "../hooks/useComposerToolbar";
import type { AICLI } from "../types";
import { COMPOSER_TOOL_IDS, type ComposerToolId, type ComposerToolVariant } from "../composerTools";
import { COLLECTION_DRAFTS } from "../store/messageHistory";
import { ComposerActionsButton, type ComposerActionsButtonProps } from "./ComposerActionsButton";
import { ComposerAnswerButton } from "./ComposerAnswerButton";
import { ComposerContextRing } from "./ComposerContextRing";
import { ComposerForkButton } from "./ComposerForkButton";
import { ComposerMemoryButton, type ComposerMemoryButtonProps } from "./ComposerMemoryButton";
import { ComposerMicButton } from "./ComposerMicButton";
import { ComposerModelButton, type ComposerModelButtonProps } from "./ComposerModelButton";
import { ComposerMoreButton, type ComposerMenuHost } from "./ComposerMoreButton";
import { ComposerNewInputButton } from "./ComposerNewInputButton";
import { ComposerSaveCommandButton } from "./ComposerSaveCommandButton";
import { ComposerToolbarSlot } from "./ComposerToolbarSlot";
import { SquarePenIcon } from "./icons";
import { ComposerStopButton } from "./ComposerStopButton";
import { SendSplitButton, type SendSplitButtonProps } from "./SendSplitButton";
import { TerminalHistoryButton, type TerminalHistoryButtonProps } from "./TerminalHistoryButton";
import { TerminalHistoryPanel } from "./TerminalHistoryPanel";
import { DICTATION_AVAILABLE } from "../hooks/useVoiceDictation";
import { useDictationHost } from "../hooks/useDictationHost";
import { DictationStrip } from "./dictation/DictationStrip";

export type ComposerHistorySource = Pick<
  TerminalHistoryButtonProps,
  "terminalId" | "projectName" | "terminalLabel" | "onPick" | "onSend"
>;

export interface ComposerForkProps {
  canFork: boolean;
  onFork: () => void;
  canForkCopy: boolean;
  onForkCopy: () => void;
}

interface ComposerToolbarProps {
  // The composer box, which the history popovers span whatever they hang from.
  boxRef: RefObject<HTMLDivElement | null>;
  // The composer's editor: where its mic dictates, whatever has focus.
  editorRef: RefObject<HTMLElement | null>;
  history: ComposerHistorySource;
  onNewInput: () => void;
  // Null when the tool has nothing to offer this terminal: it then shows in
  // neither place, without touching where the user keeps it.
  actions: ComposerActionsButtonProps | null;
  memory: ComposerMemoryButtonProps | null;
  model: ComposerModelButtonProps | null;
  fork: ComposerForkProps;
  // Saving the prompt as an lpm command; null where the terminal runs no agent.
  saveCommand: { disabled: boolean; onSave: () => void } | null;
  // Asking for a video or an image instead of a text answer: the one
  // asked for, each kind's tool, and the agent the hover cards name.
  answer: { kind: AnswerKind | null; tools: ComposerAnswerTools; turnOff: () => void; agent: AICLI | null };
  send: SendSplitButtonProps;
  // Stops the terminal's agent while it works; Send takes its place again once
  // something is typed, to queue it.
  onStop?: () => void;
  // History › Drafts asked for from outside the row (a toast's Open Drafts),
  // wherever the Drafts tool sits.
  draftsOpen: boolean;
  onDraftsClose: () => void;
}

// The button row under the terminal input. Every tool but Send lives either
// here, as a button, or in the More menu at the row's end, and the user moves
// it between the two from either place.
export function ComposerToolbar({
  boxRef,
  editorRef,
  history,
  onNewInput,
  actions,
  memory,
  model,
  fork,
  saveCommand,
  answer,
  send,
  onStop,
  draftsOpen,
  onDraftsClose,
}: ComposerToolbarProps) {
  // Dictating into this composer: the recorder takes over the row — the
  // strip where the tools were, the mic as the one button beside them. A
  // failed take's notice keeps the strip but gives Send back.
  const dictationPhase = useDictationHost(boxRef);
  const dictating = dictationPhase !== null;
  const recording = dictating && dictationPhase !== "error";
  // Nothing Send can do: an empty field, unless video is on and asks for a recap.
  const sendIdle = send.disabled && !send.subjects;
  const layout = useComposerToolbar({
    mic: DICTATION_AVAILABLE,
    actions: actions !== null,
    memory: memory !== null,
    model: model !== null,
    fork: fork.canFork,
    forkCopy: fork.canForkCopy,
    saveCommand: saveCommand !== null,
    video: answer.tools.video !== null,
    image: answer.tools.image !== null,
  });

  const renderTool = (id: ComposerToolId, variant: ComposerToolVariant, host?: ComposerMenuHost) => {
    switch (id) {
      case "mic":
        return (
          <ComposerMicButton
            into={editorRef}
            variant={variant}
            onPick={host?.close}
            prominent={variant === "button" && (sendIdle || recording)}
          />
        );
      case "actions":
        return (
          actions && (
            <ComposerActionsButton {...actions} align="left" variant={variant} onOpenChange={host?.onOpenChange} />
          )
        );
      case "newInput":
        return (
          <ComposerNewInputButton
            variant={variant}
            onClick={() => {
              host?.close();
              onNewInput();
            }}
          />
        );
      case "drafts":
        return (
          <TerminalHistoryButton
            {...history}
            boxRef={boxRef}
            scheduled
            initialCollection={COLLECTION_DRAFTS}
            icon={<SquarePenIcon />}
            tooltip="Drafts"
            ariaLabel="Drafts"
            variant={variant}
            onOpenChange={host?.onOpenChange}
          />
        );
      case "history":
        return (
          <TerminalHistoryButton
            {...history}
            boxRef={boxRef}
            scheduled
            variant={variant}
            onOpenChange={host?.onOpenChange}
          />
        );
      case "memory":
        return memory && <ComposerMemoryButton {...memory} variant={variant} onOpenChange={host?.onOpenChange} />;
      case "model":
        return model && <ComposerModelButton {...model} variant={variant} onOpenChange={host?.onOpenChange} />;
      case "fork":
        return (
          <ComposerForkButton
            kind="fork"
            variant={variant}
            onClick={() => {
              host?.close();
              fork.onFork();
            }}
          />
        );
      case "forkCopy":
        return (
          <ComposerForkButton
            kind="forkCopy"
            variant={variant}
            onClick={() => {
              host?.close();
              fork.onForkCopy();
            }}
          />
        );
      case "saveCommand":
        return (
          saveCommand && (
            <ComposerSaveCommandButton
              variant={variant}
              disabled={saveCommand.disabled}
              onClick={() => {
                host?.close();
                saveCommand.onSave();
              }}
            />
          )
        );
      case "video":
      case "image": {
        const tool = answer.tools[id];
        return tool && <ComposerAnswerButton {...tool} kind={id} agent={answer.agent} variant={variant} onPick={host?.close} />;
      }
    }
  };

  // Model and the mic keep their seats at the right edge beside Send; every
  // other button sits on the left, in canonical order, with the More menu
  // after them. With nothing to send, the mic takes Send's place.
  // The answer asked for wears its pressed button in its seat beside Video
  // while it's on, even when its tool lives in the More menu, so it stays in
  // sight and one click from undone.
  const shownAnswer = answer.kind && !layout.toolbar.includes(answer.kind) ? answer.kind : null;
  const left = COMPOSER_TOOL_IDS.filter(
    (id) => id !== "model" && id !== "mic" && (layout.toolbar.includes(id) || id === shownAnswer),
  );
  const micBesideSend = layout.toolbar.includes("mic");
  const slot = (id: ComposerToolId) => (
    <ComposerToolbarSlot
      key={id}
      id={id}
      isDefault={layout.isDefault}
      onMove={() => layout.move(id, false)}
      onReset={layout.reset}
    >
      {renderTool(id, "button")}
    </ComposerToolbarSlot>
  );

  return (
    <div data-dictation-host className="flex items-center justify-between gap-2 px-2 pb-1">
      {dictating ? (
        <div className="dictation-tone-composer flex min-w-0 flex-1">
          <DictationStrip />
        </div>
      ) : (
        <div className="flex items-center gap-1">
          {left.map((id) =>
            id === shownAnswer ? (
              <span key={id} className="inline-flex">
                {renderTool(id, "button")}
              </span>
            ) : (
              slot(id)
            ),
          )}
          {layout.menu.length > 0 && (
            <ComposerMoreButton
              tools={layout.menu}
              isDefault={layout.isDefault}
              renderRow={(id, host) => renderTool(id, "row", host)}
              onMove={(id) => layout.move(id, true)}
              onReset={layout.reset}
            />
          )}
        </div>
      )}
      <div className="flex shrink-0 items-center gap-1.5">
        {!dictating && <ComposerContextRing tab={history.terminalId} />}
        {layout.toolbar.includes("model") && slot("model")}
        {micBesideSend ? slot("mic") : recording && <ComposerMicButton into={editorRef} prominent />}
        {onStop && sendIdle && !recording ? (
          <ComposerStopButton onStop={onStop} />
        ) : (
          !(micBesideSend && sendIdle) && !recording && <SendSplitButton {...send} />
        )}
      </div>
      <TerminalHistoryPanel
        {...history}
        open={draftsOpen}
        onClose={onDraftsClose}
        boxRef={boxRef}
        scheduled
        initialCollection={COLLECTION_DRAFTS}
      />
    </div>
  );
}
