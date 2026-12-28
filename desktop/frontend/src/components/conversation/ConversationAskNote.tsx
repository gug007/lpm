import { useState } from "react";
import { fieldTooLong, NOTE_TOO_LONG } from "../../answerLength";
import { isImeComposing } from "../../imeComposing";
import { ConversationAskAlert } from "./ConversationAskAlert";

const FIELD =
  "h-8 w-full min-w-0 rounded-[8px] bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)] px-2.5 text-[13px] text-[var(--text-primary)] outline-none shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_45%,transparent)] placeholder:text-[var(--text-muted)]";

// The note that goes with a preview's answer: the one written, which a click
// opens, or the field it's written in — ↵ keeps it, Esc leaves it as it was.
export function ConversationAskNote({
  note,
  editing,
  onEdit,
  onSave,
  onClose,
}: {
  note: string;
  editing: boolean;
  onEdit: () => void;
  onSave: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(note);
  if (!editing) {
    if (!note) return null;
    return (
      <button
        type="button"
        onClick={onEdit}
        className="self-start break-words text-left text-[12.5px] text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
      >
        <span className="font-medium text-[var(--text-secondary)]">Note</span> · {note}
      </button>
    );
  }
  const long = fieldTooLong(text);
  return (
    <div className="flex flex-col gap-1.5">
      <input
        autoFocus
        aria-label="Note"
        aria-invalid={long || undefined}
        value={text}
        placeholder="A note to go with your answer"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === "Enter") {
            e.preventDefault();
            if (!long) onSave(text);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
        className={FIELD}
      />
      {long && <ConversationAskAlert text={NOTE_TOO_LONG} />}
    </div>
  );
}
