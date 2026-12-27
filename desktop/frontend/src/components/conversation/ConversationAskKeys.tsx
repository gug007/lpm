import type { ReactNode } from "react";
import type { AgentDialog } from "../../agentDialog";
import type { FormAction } from "../../agentDialogForm";

const CAP =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] bg-[color-mix(in_srgb,var(--text-primary)_9%,transparent)] px-1 font-sans text-[11px] font-medium leading-none text-[var(--text-secondary)] group-focus-within/ask:bg-[color-mix(in_srgb,var(--accent-amber)_16%,transparent)] group-focus-within/ask:text-[var(--accent-amber-text)] hover:bg-[color-mix(in_srgb,var(--text-primary)_16%,transparent)] hover:text-[var(--text-primary)]";

// The terminal's keys for the question, which the card takes too once clicked
// (they take the card's amber then): each also works as a button.
export function ConversationAskKeys({
  dialog,
  onAct,
  onNote,
  onClose,
}: {
  dialog: AgentDialog;
  onAct: (action: FormAction) => void;
  onNote: () => void;
  /** Esc closes the card instead of the questions. */
  onClose?: () => void;
}) {
  const cap = (label: string, title: string, run: () => void) => (
    <button key={label} type="button" title={title} aria-label={title} onClick={run} className={CAP}>
      {label}
    </button>
  );
  const group = (caps: ReactNode[], does: string) => (
    <span className="inline-flex items-center gap-1">
      {caps}
      <span className="ml-0.5">{does}</span>
    </span>
  );
  const next = () => onAct({ kind: "step", by: 1 });
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12px] text-[var(--text-muted)]">
      {dialog.tabs &&
        group(
          [
            cap("Tab", "Next question", next),
            cap("←", "Previous question", () => onAct({ kind: "step", by: -1 })),
            cap("→", "Next question", next),
          ],
          "switch question",
        )}
      {dialog.preview &&
        group(
          [
            cap("↑", "Preview the answer above", () => onAct({ kind: "move", by: -1 })),
            cap("↓", "Preview the answer below", () => onAct({ kind: "move", by: 1 })),
          ],
          "preview",
        )}
      {dialog.note !== undefined && group([cap("n", "Write a note", onNote)], "note")}
      {onClose
        ? group([cap("Esc", "Close", onClose)], "close")
        : group([cap("Esc", "Cancel the questions", () => onAct({ kind: "cancel" }))], "cancel")}
    </div>
  );
}
