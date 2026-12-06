import { PenLine } from "lucide-react";
import type { AgentDialogOption } from "../../agentDialog";

const AMEND =
  "inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-[8px] px-2 py-1 text-left text-[12.5px] text-[var(--text-secondary)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text-primary)_12%,transparent)] transition-colors hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// A permission prompt's yes and no with words for the agent, as Tab amends
// them in the terminal: picked, the words are written in the message box.
export function ConversationAskAmends({
  boxes,
  onPick,
}: {
  boxes: AgentDialogOption[];
  onPick: (box: AgentDialogOption) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-[var(--text-muted)]">Or answer with a note:</span>
      {boxes.map((box) => (
        <button key={box.key} type="button" onClick={() => onPick(box)} className={AMEND}>
          <PenLine size={12} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
          <span className="min-w-0 break-words">{box.label}</span>
        </button>
      ))}
    </div>
  );
}
