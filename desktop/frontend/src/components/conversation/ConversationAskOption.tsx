import { CornerDownLeft, SquareTerminal } from "lucide-react";
import type { AgentDialogOption } from "../../agentDialog";
import { optionText } from "../../conversation/ask";

const KEY_CAP =
  "inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] font-mono text-[11px] font-semibold leading-none";
const CAP_ON = "bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-[var(--accent-amber-text)]";
const CAP_OFF = "bg-[color-mix(in_srgb,var(--text-primary)_9%,transparent)] text-[var(--text-secondary)]";
// The answer ↵ would pick in the terminal carries the card's amber; the rest stay plain.
const ON =
  "bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_55%,transparent)]";
const OFF =
  "bg-[color-mix(in_srgb,var(--text-primary)_2.5%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text-primary)_12%,transparent)]";
const HOVER = "hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]";
const BADGE =
  "rounded-full bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)] px-[7px] py-0.5 text-[11px] font-medium leading-none text-[var(--accent-green-text)]";
const ICON = "shrink-0 text-[var(--text-muted)]";

// One of the agent's answers, with the number key that also picks it. An answer
// that explains itself is a row with its meaning under it; a plain one, a button.
// One typed in the terminal says so.
export function ConversationAskOption({
  option,
  listed,
  onPick,
}: {
  option: AgentDialogOption;
  listed: boolean;
  onPick: (option: AgentDialogOption) => void;
}) {
  const { label, recommended } = optionText(option);
  const tone = option.selected ? ON : OFF;
  const key = <kbd className={`${KEY_CAP} ${option.selected ? CAP_ON : CAP_OFF}`}>{option.key}</kbd>;
  const badge = recommended && <span className={BADGE}>Recommended</span>;
  const typed = option.typed && <SquareTerminal size={14} aria-hidden="true" className={ICON} />;
  if (listed) {
    const meaning = option.description || (option.typed ? "Type it in the terminal" : "");
    return (
      <button
        type="button"
        onClick={() => onPick(option)}
        aria-keyshortcuts={option.key}
        className={`flex min-h-11 w-full items-start gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[var(--text-primary)] ${tone} ${HOVER}`}
      >
        {key}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-px">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] font-medium leading-snug">
            <span className="min-w-0 break-words">{label}</span>
            {badge}
          </span>
          {meaning && (
            <span className="break-words text-[12.5px] leading-snug text-[var(--text-muted)]">{meaning}</span>
          )}
        </span>
        {typed ||
          (option.selected && <CornerDownLeft size={14} aria-hidden="true" className={`mt-[3px] ${ICON}`} />)}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onPick(option)}
      aria-keyshortcuts={option.key}
      className={`inline-flex min-h-9 max-w-full items-center gap-2 rounded-[9px] px-2.5 py-1 text-left text-[13px] font-medium text-[var(--text-primary)] ${tone} ${HOVER}`}
    >
      {key}
      <span className="min-w-0 break-words">{label}</span>
      {badge}
      {typed}
    </button>
  );
}
