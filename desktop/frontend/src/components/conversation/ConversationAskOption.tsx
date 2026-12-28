import { Check, CornerDownLeft, MessageSquare, PenLine, Square, SquareCheck } from "lucide-react";
import type { MouseEvent } from "react";
import { keyLabel, SUBMIT_KEY, toggles, type AgentDialogOption } from "../../agentDialog";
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
// In a pick-many question the amber is for the ticked answers, so the one the keys
// are on has a stronger ring, ticked or not.
const ON_AIMED =
  "bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)] shadow-[inset_0_0_0_1.5px_var(--accent-amber)]";
const OFF_AIMED =
  "bg-[color-mix(in_srgb,var(--text-primary)_2.5%,transparent)] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--text-primary)_45%,transparent)]";
// A long answer shares its row with the short ones where the card is narrow.
const LONG_LABEL = 24;
const SHARES_ROW = "@max-xl:flex-[1_1_10rem]";
const HOVER = "hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]";
const BADGE =
  "rounded-full bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)] px-[7px] py-0.5 text-[11px] font-medium leading-none text-[var(--accent-green-text)]";
const ICON = "shrink-0 text-[var(--text-muted)]";

// One of the agent's answers, with the number key that also picks it. An answer
// that explains itself is a row with its meaning under it; a plain one, a button.
// One written as text says so, with what its box holds, and "Chat about this"
// says it moves to a message. In a pick-many question the ticked answers carry
// the amber, and Submit shows the Tab that takes it. In a form, the answer a
// question already has is ticked.
export function ConversationAskOption({
  option,
  listed,
  onPick,
}: {
  option: AgentDialogOption;
  listed: boolean;
  onPick: (e: MouseEvent) => void;
}) {
  const { label, recommended } = optionText(option);
  const ticks = toggles(option);
  const boxed = ticks || (!!option.input && option.checked !== undefined);
  const on = boxed ? option.checked : option.selected;
  const aimed = boxed && option.selected;
  const tone = on ? (aimed ? ON_AIMED : ON) : aimed ? OFF_AIMED : OFF;
  const submits = option.key === SUBMIT_KEY;
  const shortcut = submits ? "Tab" : option.key;
  const key = <kbd className={`${KEY_CAP} ${on ? CAP_ON : CAP_OFF}`}>{keyLabel(option)}</kbd>;
  const badge = (
    <>
      {recommended && <span className={BADGE}>Recommended</span>}
      {option.chosen && (
        <Check size={14} role="img" aria-label="Your answer" className="shrink-0 text-[var(--accent-green-text)]" />
      )}
    </>
  );
  const Box = option.checked ? SquareCheck : Square;
  const icon =
    (option.input && <PenLine size={14} aria-hidden="true" className={ICON} />) ||
    (option.chat && <MessageSquare size={14} aria-hidden="true" className={ICON} />) ||
    (ticks && <Box size={14} aria-hidden="true" className={ICON} />);
  if (listed) {
    const meaning = option.description || typedMeaning(option);
    return (
      <button
        type="button"
        onClick={onPick}
        aria-keyshortcuts={shortcut}
        aria-pressed={boxed ? option.checked : undefined}
        data-highlighted={option.selected || undefined}
        className={`flex min-h-11 w-full items-start gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[var(--text-primary)] ${tone} ${HOVER}`}
      >
        {key}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-px">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] font-medium leading-snug">
            <span className="min-w-0 break-words">{label}</span>
            {badge}
          </span>
          {meaning && (
            <span className="whitespace-pre-line break-words text-[12.5px] leading-snug text-[var(--text-muted)]">{meaning}</span>
          )}
        </span>
        {icon ||
          (option.selected && !submits && (
            <CornerDownLeft size={14} aria-hidden="true" className={`mt-[3px] ${ICON}`} />
          ))}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onPick}
      aria-keyshortcuts={shortcut}
      aria-pressed={boxed ? option.checked : undefined}
      className={`inline-flex min-h-9 max-w-full items-center gap-2 rounded-[9px] px-2.5 py-1 text-left text-[13px] font-medium text-[var(--text-primary)] ${tone} ${HOVER} ${label.length > LONG_LABEL ? SHARES_ROW : ""}`}
    >
      {key}
      <span className="min-w-0 break-words">{label}</span>
      {badge}
      {icon}
    </button>
  );
}

function typedMeaning(option: AgentDialogOption): string {
  if (option.input && option.text) return `“${option.text}”`;
  if (option.input) return option.approves ? "Write what should change" : "Type your own answer";
  return option.chat ? "Close the question and reply in a message" : "";
}
