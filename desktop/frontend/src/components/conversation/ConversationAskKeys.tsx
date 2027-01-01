import { Fragment, type ReactNode } from "react";
import type { AgentDialog } from "../../agentDialog";
import type { FormAction } from "../../agentDialogForm";
import { CANCELS } from "./useCancelGuard";

const CAP =
  "rounded px-0.5 font-medium text-[var(--text-secondary)] group-focus-within/ask:text-[var(--accent-amber-text)] hover:bg-[color-mix(in_srgb,var(--text-primary)_12%,transparent)] hover:text-[var(--text-primary)]";

// The terminal's keys for the question, which the card takes too once clicked
// (they take the card's amber then): each also works as a button.
export function ConversationAskKeys({
  dialog,
  warning,
  onAct,
  onNote,
  onClose,
}: {
  dialog: AgentDialog;
  /** What a second Esc drops, in place of the keys once the first was pressed. */
  warning: string | null;
  onAct: (action: FormAction) => void;
  onNote: () => void;
  /** Esc closes the card instead of the questions. */
  onClose?: () => void;
}) {
  if (warning) {
    return (
      <button
        type="button"
        {...{ [CANCELS]: "" }}
        onClick={() => onAct({ kind: "cancel" })}
        className="ml-auto text-[12px] text-[var(--accent-amber-text)]"
      >
        <span role="status">{warning}</span>
      </button>
    );
  }
  const cap = (label: string, title: string, run: () => void) => (
    <button key={label} type="button" title={title} aria-label={title} onClick={run} className={CAP}>
      {label}
    </button>
  );
  const groups: { does: string; caps: ReactNode[] }[] = [];
  if (dialog.tabs) {
    groups.push({
      does: "switch question",
      caps: [
        cap("←", "Previous question", () => onAct({ kind: "step", by: -1 })),
        cap("→", "Next question", () => onAct({ kind: "step", by: 1 })),
      ],
    });
  }
  if (dialog.preview) {
    groups.push({
      does: "preview",
      caps: [
        cap("↑", "Preview the answer above", () => onAct({ kind: "move", by: -1 })),
        cap("↓", "Preview the answer below", () => onAct({ kind: "move", by: 1 })),
      ],
    });
  }
  if (dialog.note !== undefined) groups.push({ does: "note", caps: [cap("n", "Write a note", onNote)] });
  groups.push(
    onClose
      ? { does: "close", caps: [cap("Esc", "Close", onClose)] }
      : { does: "cancel", caps: [cap("Esc", "Cancel the questions", () => onAct({ kind: "cancel" }))] },
  );
  return (
    <div className="ml-auto flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-[var(--text-muted)]">
      {groups.map(({ does, caps }, i) => (
        <Fragment key={does}>
          {i > 0 && <span aria-hidden="true">·</span>}
          <span className="inline-flex items-center gap-0.5">
            {caps}
            <span className="ml-0.5">{does}</span>
          </span>
        </Fragment>
      ))}
    </div>
  );
}
