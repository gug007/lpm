import { CornerDownLeft, PenLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { keyLabel, type AgentDialogOption } from "../agentDialog";
import { ANSWER_TOO_LONG, tooLong } from "../answerLength";
import { askDraft, keepAskDraft, onAskDraftDropped } from "../askDrafts";
import { isImeComposing } from "../imeComposing";
import { askAnswerPlaceholder, askAnswerWhat } from "../store/askAnswer";
import { CAP_OFF, CAP_ON, COMPACT_SIZE, KEY_CAP, OFF, ON } from "./conversation/askOptionTone";

interface SidebarAskOwnAnswerProps {
  draftKey: string;
  option: AgentDialogOption;
  disabled: boolean;
  onSend: (text: string) => void;
}

/** The choice that takes an answer in one's own words, as a field: ↵ sends it
 *  and hands the keys back to where they were, Esc clears it. In a pick-many
 *  question it ticks the choice, and Submit still sends the answers. */
export function SidebarAskOwnAnswer({ draftKey, option, disabled, onSend }: SidebarAskOwnAnswerProps) {
  const [draft, setDraft] = useState(() => askDraft(draftKey));
  const text = draft ?? option.text ?? "";
  // Words sent stay in the field until the agent's own box shows them.
  const [sent, setSent] = useState(false);
  const [held, setHeld] = useState(option.text);
  if (held !== option.text) {
    setHeld(option.text);
    if (sent) setDraft(undefined);
    setSent(false);
  }
  useEffect(
    () =>
      onAskDraftDropped((key) => {
        if (key !== draftKey) return;
        setDraft(undefined);
        setSent(false);
      }),
    [draftKey],
  );
  const cameFrom = useRef<HTMLElement | null>(null);
  const long = tooLong(text);
  const ready = !disabled && !long && (text.trim() !== "" || (option.checked !== undefined && !!option.text));
  const write = (next: string) => {
    setDraft(next);
    setSent(false);
    keepAskDraft(draftKey, next);
  };
  const leave = (field?: HTMLElement) => {
    if (cameFrom.current?.isConnected) cameFrom.current.focus({ preventScroll: true });
    else field?.blur();
  };
  const send = () => {
    if (!ready) return;
    keepAskDraft(draftKey, "");
    onSend(text);
    setDraft(text);
    setSent(true);
    leave();
  };
  const on = option.checked ?? option.selected;
  const Send = ready ? CornerDownLeft : PenLine;
  return (
    <div
      className={`flex min-w-0 flex-wrap items-center focus-within:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_55%,transparent)] ${COMPACT_SIZE.row} ${COMPACT_SIZE.label} ${on ? ON : OFF}`}
    >
      <kbd className={`${KEY_CAP} ${COMPACT_SIZE.cap} ${on ? CAP_ON : CAP_OFF}`}>{keyLabel(option)}</kbd>
      <input
        aria-label={askAnswerWhat(option)}
        title={option.label}
        aria-invalid={long || undefined}
        value={text}
        readOnly={disabled}
        placeholder={askAnswerPlaceholder(null, option)}
        spellCheck={false}
        onChange={(e) => write(e.target.value)}
        onFocus={(e) => (cameFrom.current = e.relatedTarget as HTMLElement | null)}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            send();
          } else if (e.key === "Escape") {
            e.preventDefault();
            if (text) write("");
            else leave(e.currentTarget);
          }
        }}
        className="min-w-0 flex-1 bg-transparent text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
      />
      <button
        type="button"
        disabled={!ready}
        onClick={send}
        aria-label="Send the answer"
        title="Send the answer"
        className="flex shrink-0 text-[var(--accent-amber-text)] disabled:text-[var(--text-muted)]"
      >
        <Send size={COMPACT_SIZE.icon} aria-hidden="true" />
      </button>
      {long && (
        <p role="alert" className="w-full text-[10.5px] text-[var(--accent-red-text)]">
          {ANSWER_TOO_LONG}
        </p>
      )}
    </div>
  );
}
