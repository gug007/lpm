import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchoredPanel } from "../hooks/useAnchoredPanel";
import { useOverlay } from "../store/overlay";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { answerSendLabel, videoSendLabel, type AnswerKind } from "../answerKind";
import { AnswerKindIcon } from "./AnswerKindIcon";
import { ANSWER_ACCENT, SEND_SHELL_CLASS, sendAnswerFaceClass, sendFaceClass, sendGlow, sendShellTint } from "./composerSendStyles";
import { MENU_PANEL_CLASS } from "./ui/ContextMenuShell";
import { stepMenuFocus } from "./ui/menuArrowKeys";
import { MIN_DUPES } from "./DuplicatesMenuItem";
import { ChevronUpIcon, SendIcon } from "./icons";
import { ScheduledEditMenuItems } from "./ScheduledEditMenuItems";
import { SendMenuItems } from "./SendMenuItems";
import { Tooltip } from "./ui/Tooltip";
import { enterHint } from "../shortcutHints";
import type { VideoQuality } from "../videoQuality";
import { VIDEO_SUBJECT_SEND_LABEL, type VideoSubject } from "../videoSubjects";
import { VideoSubjectMenuItems } from "./VideoSubjectMenuItems";

export interface SendSplitButtonProps {
  // Nothing to send (empty/whitespace) — disables both the send and draft paths.
  disabled: boolean;
  // A composer action transform is running; the field is locked, so hold off.
  busy: boolean;
  onSend: () => void;
  onSaveDraft: () => void;
  // Send it and leave the chat scrolled where it is, where the prompt goes to a
  // chat that would otherwise scroll down to it.
  onSendInPlace?: () => void;
  // File the prompt under this project's to-dos instead of sending it;
  // `hint` says where it goes.
  saveTodo?: { run: () => void; hint: string };
  // Queue this prompt to go out once the terminal's agent finishes its turn;
  // `hint` says what it waits for.
  sendWhenDone?: { run: () => void; hint: string };
  // Open the picker for when to send this prompt instead of now.
  onSendLater?: () => void;
  // Open the picker for a tab elsewhere — another tab here, or one in another
  // open project — to send this prompt to instead.
  onSendElsewhere?: () => void;
  // Ask it in a fork of this conversation, in a new tab.
  onSendInFork?: () => void;
  // Spin up `count` project duplicates that each run this prompt in parallel.
  onRunInDuplicates?: (count: number) => void;
  // The prompt asks for a video or an image instead of a text answer:
  // the button says which and wears the accent for answers that aren't text.
  answer?: AnswerKind | null;
  // The quality of the video it asks for, said when it isn't the normal one.
  quality?: VideoQuality;
  // Video is on and the field is empty: Send asks for a recap instead of
  // waiting for a prompt, and its menu lists what else a video can be about.
  subjects?: { items: VideoSubject[]; onPick: (s: VideoSubject) => void };
  // The input changes a prompt that stays on the schedule: the button saves it,
  // and the menu holds what else can be done with it.
  scheduled?: { onSendNow: () => void; onNewTime: () => void };
  // Said on the button instead of the send arrow: "Start Claude", "Save".
  label?: string;
  // A take is being recorded into the prompt: Send puts its words in first. The
  // menu's ways to send wait for them.
  dictating?: boolean;
  // The width to fill while Stop shares this seat.
  seat?: string;
  // Esc closed the menu: the prompt takes the keys back.
  onEscape?: () => void;
}

const MENU_WIDTH = 300;

// The composer's send control: a split button whose primary half sends the
// prompt (unchanged ↵ behaviour) and whose caret half opens a menu of the other
// ways to send it. The menu is anchored above the button (the composer sits at the bottom of the
// pane) and portaled so the composer's rounded, clipping ancestors can't cut it off.
export function SendSplitButton({ disabled, busy, onSend, onSaveDraft, onSendInPlace, saveTodo, sendWhenDone, onSendLater, onSendElsewhere, onSendInFork, onRunInDuplicates, answer = null, quality, subjects, scheduled, label, dictating = false, seat = "", onEscape }: SendSplitButtonProps) {
  const [open, setOpen] = useState(false);
  // How many copies "Run in duplicates" spins up; adjusted inline in the menu
  // and carried over as the seeded Copies count when the dialog opens.
  const [dupes, setDupes] = useState(MIN_DUPES);
  const inert = (disabled && !subjects && !dictating) || busy;
  const menuInert = inert || dictating;
  // Shared anchored-panel infra owns the upward positioning, viewport clamp, and
  // outside-click dismiss — the sibling SplitButton uses it the same way.
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open,
    onClose: () => setOpen(false),
    width: MENU_WIDTH,
    side: "above",
  });

  useOverlay(open);

  // Esc closes the menu, Tab leaves it and the arrows move through its rows.
  // Captured and stopped, so none of them also acts on the composer, which may
  // still have the focus.
  const caretRef = useRef<HTMLButtonElement>(null);
  const escape = useRef(onEscape);
  escape.current = onEscape;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        escape.current?.();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        stepMenuFocus(panelRef.current, e.key === "ArrowDown" ? 1 : -1);
      } else if (e.key === "Tab" && panelRef.current?.contains(document.activeElement)) {
        setOpen(false);
        caretRef.current?.focus();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open, panelRef]);

  // Opened with a key, the menu starts on its first row.
  const byKey = useRef(false);
  const placed = open && style !== null;
  useEffect(() => {
    if (placed && byKey.current) stepMenuFocus(panelRef.current, 1);
  }, [placed, panelRef]);

  // The menu can't outlive the enabled state (e.g. the field is cleared while open).
  useEffect(() => {
    if (menuInert && open) setOpen(false);
  }, [menuInert, open]);

  const divider = inert ? "bg-[var(--composer-border)]" : "bg-[var(--bg-primary)]/20";
  const plainLabel = subjects ? videoSendLabel(VIDEO_SUBJECT_SEND_LABEL, quality) : answer ? answerSendLabel(answer, quality) : (label ?? "Send");
  const sendLabel = dictating ? `Insert and ${plainLabel[0].toLowerCase()}${plainLabel.slice(1)}` : plainLabel;

  return (
    <div
      ref={triggerRef}
      className={`${SEND_SHELL_CLASS} ${seat} ${sendShellTint(inert, answer !== null)}`}
      style={sendGlow(inert, answer ? ANSWER_ACCENT : undefined)}
    >
      <Tooltip content={`${sendLabel}  ·  ${enterHint({ meta: dictating })}`} delay={COMPOSER_TOOLTIP_DELAY_MS} triggerClassName="flex flex-1">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onSend();
          }}
          disabled={inert}
          aria-label={sendLabel}
          className={`flex-1 ${answer || label ? sendAnswerFaceClass(inert) : sendFaceClass(inert, "rounded-l-lg")}`}
        >
          {answer ? (
            <>
              <AnswerKindIcon kind={answer} onSend />
              {plainLabel}
            </>
          ) : (
            label ?? <SendIcon />
          )}
        </button>
      </Tooltip>
      <span className={`h-3.5 w-px ${divider}`} />
      <button
        ref={caretRef}
        type="button"
        onClick={(e) => {
          byKey.current = e.detail === 0;
          setOpen((v) => !v);
        }}
        disabled={menuInert}
        aria-label="More send options"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex h-7 items-center justify-center rounded-r-lg pl-1.5 pr-2 transition-colors [&>svg]:h-3 [&>svg]:w-3 ${
          inert
            ? "text-[var(--composer-fg-muted)]"
            : menuInert
              ? "text-[var(--bg-primary)]/40"
              : `text-[var(--bg-primary)]/70 hover:bg-black/10 hover:text-[var(--bg-primary)] ${
                open ? "bg-black/10 text-[var(--bg-primary)]" : ""
              }`
        }`}
      >
        <ChevronUpIcon />
      </button>

      {open &&
        style &&
        createPortal(
          <div ref={panelRef} role="menu" style={style} className={`z-[80] ${MENU_PANEL_CLASS}`}>
            {subjects ? (
              <VideoSubjectMenuItems
                items={subjects.items}
                onPick={(s) => {
                  setOpen(false);
                  subjects.onPick(s);
                }}
              />
            ) : scheduled ? (
              <ScheduledEditMenuItems {...scheduled} onPicked={() => setOpen(false)} />
            ) : (
              <SendMenuItems
                {...{ onSaveDraft, onSendInPlace, saveTodo, sendWhenDone, onSendLater, onSendElsewhere, onSendInFork, onRunInDuplicates }}
                dupes={dupes}
                onDupes={setDupes}
                onPicked={() => setOpen(false)}
              />
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
