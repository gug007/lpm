import { Check, CornerDownLeft, PenLine, Square, SquareCheck } from "lucide-react";
import type { MouseEvent } from "react";
import { keyLabel, SUBMIT_KEY, toggles, type AgentDialogOption } from "../../agentDialog";
import { optionText } from "../../conversation/ask";
import {
  CAP_OFF,
  CAP_ON,
  CAP_SOLID,
  CHAT_SIZE,
  COMPACT_SIZE,
  HOVER,
  HOVER_SOLID,
  KEY_CAP,
  OFF,
  OFF_AIMED,
  ON,
  ON_AIMED,
  SOLID,
} from "./askOptionTone";

// A long answer shares its row with the short ones where the card is narrow.
const LONG_LABEL = 24;
const SHARES_ROW = "@max-xl:flex-[1_1_10rem]";
const BADGE = "rounded-full px-[7px] py-0.5 text-[11px] font-medium leading-none";
const GREEN_BADGE = "bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)] text-[var(--accent-green-text)]";
const ICON = "shrink-0 text-[var(--text-muted)]";

// One of the agent's answers, with the number key that also picks it. An answer
// that explains itself is a row with its meaning under it; a plain one, a button,
// filled when ↵ would pick it. One written as text shows what its box holds. In a
// pick-many question the ticked answers carry the amber, and Submit shows the Tab
// that takes it. In a form, the answer a question already has is ticked. `joined`,
// a pen closes its end. `compact`, for the sidebar's card, which takes no keys,
// it's smaller and its tooltip has all it says.
export function ConversationAskOption({
  option,
  listed,
  joined = false,
  compact = false,
  disabled = false,
  onPick,
}: {
  option: AgentDialogOption;
  listed: boolean;
  joined?: boolean;
  compact?: boolean;
  disabled?: boolean;
  onPick: (e: MouseEvent) => void;
}) {
  const { label, recommended } = optionText(option);
  const ticks = toggles(option);
  const boxed = ticks || (!!option.input && option.checked !== undefined);
  const on = boxed ? option.checked : option.selected;
  const aimed = boxed && option.selected;
  const solid = !listed && !boxed && on;
  const tone = solid ? SOLID : on ? (aimed ? ON_AIMED : ON) : aimed ? OFF_AIMED : OFF;
  const submits = option.key === SUBMIT_KEY;
  const size = compact ? COMPACT_SIZE : CHAT_SIZE;
  const shortcut = compact ? undefined : submits ? "Tab" : option.key;
  const title = compact ? [label, option.description].filter(Boolean).join("\n") : undefined;
  const key = <kbd className={`${KEY_CAP} ${size.cap} ${solid ? CAP_SOLID : on ? CAP_ON : CAP_OFF}`}>{keyLabel(option)}</kbd>;
  const badge = (
    <>
      {recommended && <span className={`${BADGE} ${solid ? CAP_SOLID : GREEN_BADGE}`}>Recommended</span>}
      {option.chosen && (
        <Check
          size={size.icon}
          role="img"
          aria-label="Your answer"
          className={`shrink-0 ${solid ? "" : "text-[var(--accent-green-text)]"}`}
        />
      )}
    </>
  );
  const Box = option.checked ? SquareCheck : Square;
  const icon =
    (option.input && <PenLine size={size.icon} aria-hidden="true" className={ICON} />) ||
    (ticks && <Box size={size.icon} aria-hidden="true" className={ICON} />);
  const button = {
    type: "button" as const,
    disabled,
    title,
    onClick: onPick,
    "aria-keyshortcuts": shortcut,
    "aria-pressed": boxed ? option.checked : undefined,
  };
  const shape = `min-w-0 text-left disabled:opacity-50 ${tone} ${joined ? "rounded-r-none" : ""}`;
  if (listed) {
    const meaning = option.description || (option.input && option.text ? `“${option.text}”` : "");
    const blank = option.input && !meaning;
    return (
      <button
        {...button}
        data-highlighted={option.selected || undefined}
        className={`flex w-full items-start text-[var(--text-primary)] ${(!meaning && size.line) || size.row} ${shape} ${HOVER}`}
      >
        {key}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-px">
          <span className={`flex flex-wrap items-center gap-x-2 gap-y-1 leading-snug ${blank ? "text-[var(--text-muted)]" : "font-medium"} ${size.label}`}>
            <span className="min-w-0 break-words">{label}</span>
            {badge}
          </span>
          {meaning && (
            <span className={`whitespace-pre-line break-words leading-snug text-[var(--text-muted)] ${size.meaning}`}>{meaning}</span>
          )}
        </span>
        {icon ||
          (option.selected && !submits && (
            <CornerDownLeft size={size.icon} aria-hidden="true" className={`mt-[3px] ${ICON}`} />
          ))}
      </button>
    );
  }
  return (
    <button
      {...button}
      className={`inline-flex max-w-full items-center ${size.button} ${shape} ${solid ? `font-semibold ${HOVER_SOLID}` : `font-medium text-[var(--text-primary)] ${HOVER}`} ${!compact && label.length > LONG_LABEL ? SHARES_ROW : ""}`}
    >
      {key}
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="min-w-0 break-words">{label}</span>
        {badge}
      </span>
      {icon}
    </button>
  );
}
