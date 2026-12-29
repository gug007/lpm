import { Check, Square, SquareCheck } from "lucide-react";
import type { AgentDialogTab } from "../../agentDialogForm";
import { CAP_ON } from "./askOptionTone";

const TAB = "inline-flex max-w-full items-center font-medium disabled:opacity-50";
const CHAT_SIZE = "h-7 gap-1.5 rounded-[7px] px-2.5 text-[12.5px]";
const COMPACT_SIZE = "h-[22px] gap-[5px] rounded-md px-[7px] text-[11px]";
const OFF =
  "text-[var(--text-muted)] hover:bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] hover:text-[var(--text-secondary)]";

// A form's questions, a tab each, then Submit: the one on screen in the card's
// amber, a ticked box on those answered. A click moves the form there.
export function ConversationAskTabs({
  tabs,
  compact = false,
  disabled = false,
  onPick,
}: {
  tabs: AgentDialogTab[];
  compact?: boolean;
  disabled?: boolean;
  onPick: (index: number) => void;
}) {
  const last = tabs.length - 1;
  return (
    <div role="tablist" aria-label="Questions" className={`flex min-w-0 flex-wrap ${compact ? "gap-0.5" : "gap-1"}`}>
      {tabs.map((tab, i) => {
        const Icon = i === last ? Check : tab.done ? SquareCheck : Square;
        return (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={tab.current}
            disabled={disabled}
            title={compact ? tab.label : undefined}
            onClick={() => onPick(i)}
            className={`${TAB} ${compact ? COMPACT_SIZE : CHAT_SIZE} ${tab.current ? CAP_ON : OFF}`}
          >
            <Icon size={compact ? 11 : 13} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
