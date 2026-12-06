import { PenLine, X } from "lucide-react";
import { askAnswerAbout, type AskAnswerTarget } from "../store/askAnswer";

const APPROVE =
  "h-6 shrink-0 rounded-md bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] px-2 text-[11px] font-medium text-[var(--text-primary)] transition-colors enabled:hover:bg-[color-mix(in_srgb,var(--text-primary)_13%,transparent)] disabled:opacity-45";

// Over the message box while it writes the answer to the agent's question:
// which question, a plan's other way to send it (with a yes), and a way out.
export function ComposerAskBanner({
  target,
  canSend,
  onApprove,
  onCancel,
}: {
  target: AskAnswerTarget;
  canSend: boolean;
  onApprove: () => void;
  onCancel: () => void;
}) {
  const { dialog, option } = target;
  const plan = !!option.approves;
  const about = askAnswerAbout(dialog);
  const what = plan ? "What to change" : option.checked !== undefined ? "Your own choice" : "Your answer";
  return (
    <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--accent-amber)_10%,transparent)] py-1 pl-2.5 pr-1 text-xs">
      <PenLine size={13} aria-hidden="true" className="shrink-0 text-[var(--accent-amber-text)]" />
      <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
        <span className="font-medium text-[var(--accent-amber-text)]">{what}</span>
        {about && ` · ${about}`}
      </span>
      {plan && (
        <button type="button" disabled={!canSend} onClick={onApprove} className={APPROVE}>
          Approve with this feedback
        </button>
      )}
      <button
        type="button"
        aria-label="Don't answer here"
        title="Don't answer here (Esc)"
        onClick={onCancel}
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
