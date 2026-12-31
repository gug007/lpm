import type { ReactNode, RefObject } from "react";
import type { AnswerKind } from "../answerKind";
import type { ComposerAnswerTools } from "../hooks/useComposerAnswer";
import { useComposerToolbar } from "../hooks/useComposerToolbar";
import type { AICLI } from "../types";
import { useToolSlots } from "../hooks/useToolSlots";
import { COMPOSER_TOOL_IDS, fitComposerTools, type ComposerToolId, type ComposerToolVariant } from "../composerTools";
import { COLLECTION_DRAFTS } from "../store/messageHistory";
import { ComposerActionsButton, type ComposerActionsButtonProps } from "./ComposerActionsButton";
import { ComposerAnswerButton } from "./ComposerAnswerButton";
import { ComposerAttachButton } from "./ComposerAttachButton";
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
import { useDictationStore } from "../store/dictation";
import { ComposerStopButton, type ComposerStopButtonProps } from "./ComposerStopButton";
import { sendBesideStopClass, stopSeatClass } from "./composerSendStyles";
import { SendSplitButton, type SendSplitButtonProps } from "./SendSplitButton";
import { TerminalHistoryButton, type TerminalHistoryButtonProps } from "./TerminalHistoryButton";
import { TerminalHistoryPanel } from "./TerminalHistoryPanel";
import { ScheduledHistoryPanel } from "./ScheduledHistoryPanel";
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
  // Picks files to put in the prompt; null where only text can be sent.
  onAttach: (() => void) | null;
  // Null when the tool has nothing to offer this terminal: it then shows in
  // neither place, without touching where the user keeps it.
  actions: ComposerActionsButtonProps | null;
  memory: ComposerMemoryButtonProps | null;
  model: ComposerModelButtonProps | null;
  // The host's own controls in the model's seat, such as what an agent not
  // started yet opens with.
  aside?: ReactNode;
  fork: ComposerForkProps;
  // Saving the prompt as an lpm command; null where the terminal runs no agent.
  saveCommand: { disabled: boolean; onSave: () => void } | null;
  // Asking for a video or an image instead of a text answer: the one
  // asked for, each kind's tool, and the agent the hover cards name.
  answer: { kind: AnswerKind | null; tools: ComposerAnswerTools; turnOff: () => void; agent: AICLI | null };
  send: SendSplitButtonProps;
  // Stops the terminal's agent while it works; Send joins it once something is
  // typed, to add it to the turn.
  stop?: ComposerStopButtonProps;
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
  onAttach,
  actions,
  memory,
  model,
  aside,
  fork,
  saveCommand,
  answer,
  send,
  stop,
  draftsOpen,
  onDraftsClose,
}: ComposerToolbarProps) {
  // Dictating into this composer: the recorder's strip takes the tools' place
  // and Send stops the take and sends it, dimmed until the words are in. A
  // failed take's notice keeps the strip but gives Send back.
  const dictationPhase = useDictationHost(boxRef);
  const dictating = dictationPhase !== null;
  const asking = useDictationStore((s) => s.discardAsked !== null) && dictating;
  const recording = dictating && dictationPhase !== "error";
  const sendAsked = useDictationStore((s) => s.sendAfter);
  const sendsTake = (dictationPhase === "recording" || dictationPhase === "transcribing") && !sendAsked;
  // Nothing Send can do: an empty field, unless video is on and asks for a recap.
  const sendIdle = send.disabled && !send.subjects;
  const layout = useComposerToolbar({
    mic: DICTATION_AVAILABLE,
    attach: onAttach !== null,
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
          <ComposerMicButton into={editorRef} variant={variant} onPick={host?.close} />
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
      case "attach":
        return (
          onAttach && (
            <ComposerAttachButton
              variant={variant}
              onClick={() => {
                host?.close();
                onAttach();
              }}
            />
          )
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

  // Buttons the row has no room for wait in the More menu until it does.
  // Model and the mic keep their seats at the right edge beside Send; every
  // other button sits on the left, in canonical order, with the More menu
  // after them. Send's seat never empties, so nothing beside it moves: Stop
  // holds it while the agent works with nothing typed and shares it once
  // something is, and Send waits there dimmed otherwise.
  // The answer asked for wears its pressed button in its seat beside Video
  // while it's on, even when its tool lives in the More menu, so it stays in
  // sight and one click from undone.
  const shownAnswer = answer.kind && !layout.toolbar.includes(answer.kind) ? answer.kind : null;
  const room = useToolSlots();
  const { row: left, crowdedOut } = fitComposerTools(
    COMPOSER_TOOL_IDS.filter(
      (id) => id !== "model" && id !== "mic" && (layout.toolbar.includes(id) || id === shownAnswer),
    ),
    { slots: room.slots, more: layout.menu.length > 0, keep: answer.kind },
  );
  const menu = COMPOSER_TOOL_IDS.filter((id) => layout.menu.includes(id) || crowdedOut.includes(id));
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
    <div data-dictation-host="sends" className="@container flex items-center gap-2 px-2 pb-1">
      {dictating ? (
        <div className="dictation-tone-composer flex min-w-0 flex-1">
          <DictationStrip wordsInField />
        </div>
      ) : (
        <div ref={room.ref} className="flex min-w-7 flex-1 items-center gap-1">
          {left.map((id) =>
            id === shownAnswer ? (
              <span key={id} className="inline-flex">
                {renderTool(id, "button")}
              </span>
            ) : (
              slot(id)
            ),
          )}
          {menu.length > 0 && (
            <ComposerMoreButton
              tools={menu}
              crowdedOut={crowdedOut}
              isDefault={layout.isDefault}
              renderRow={(id, host) => renderTool(id, "row", host)}
              onMove={(id) => layout.move(id, true)}
              onReset={layout.reset}
            />
          )}
        </div>
      )}
      <div className={`flex items-center gap-1.5 ${dictating ? "shrink-0" : "min-w-0"}`}>
        {!dictating && (
          <span className="contents @max-[16rem]:hidden">
            <ComposerContextRing tab={history.terminalId} />
          </span>
        )}
        {!dictating && aside}
        {layout.toolbar.includes("model") && (
          // Room for the recorder's question about throwing the take away.
          <span className={asking ? "contents @max-[32rem]:hidden" : "contents"}>{slot("model")}</span>
        )}
        {micBesideSend ? slot("mic") : recording && <ComposerMicButton into={editorRef} />}
        {stop && !recording && <ComposerStopButton {...stop} compact={!sendIdle} />}
        {!(stop && sendIdle && !recording) && (
          <SendSplitButton
            {...send}
            {...(sendsTake && { dictating: true, subjects: undefined, onSend: () => useDictationStore.getState().stop(true) })}
            busy={send.busy || (recording && !sendsTake)}
            seat={stop && (recording ? stopSeatClass(stop.keys) : sendBesideStopClass(stop.keys))}
            onEscape={() => editorRef.current?.focus()}
          />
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
      <ScheduledHistoryPanel {...history} boxRef={boxRef} />
    </div>
  );
}
