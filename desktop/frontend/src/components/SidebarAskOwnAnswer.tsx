import { CornerDownLeft, PenLine } from "lucide-react";
import { useRef, useState } from "react";
import { keyLabel, type AgentDialogOption } from "../agentDialog";
import { askDraft, keepAskDraft } from "../askDrafts";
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
  const [text, setText] = useState(() => askDraft(draftKey) ?? option.text ?? "");
  const cameFrom = useRef<HTMLElement | null>(null);
  const ready = !disabled && (text.trim() !== "" || (option.checked !== undefined && !!option.text));
  const write = (next: string) => {
    setText(next);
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
    leave();
  };
  const on = option.checked ?? option.selected;
  const Send = ready ? CornerDownLeft : PenLine;
  return (
    <div
      className={`flex min-w-0 items-center focus-within:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_55%,transparent)] ${COMPACT_SIZE.row} ${COMPACT_SIZE.label} ${on ? ON : OFF}`}
    >
      <kbd className={`${KEY_CAP} ${COMPACT_SIZE.cap} ${on ? CAP_ON : CAP_OFF}`}>{keyLabel(option)}</kbd>
      <input
        aria-label={askAnswerWhat(option)}
        title={option.label}
        maxLength={1000}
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
    </div>
  );
}
