import { Check, Square, SquareCheck } from "lucide-react";
import type { AgentDialogTab } from "../../agentDialogForm";

const TAB = "inline-flex h-7 max-w-full items-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] font-medium";
const ON = "bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-[var(--accent-amber-text)]";
const OFF =
  "text-[var(--text-muted)] hover:bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] hover:text-[var(--text-secondary)]";

// A form's questions, a tab each, then Submit: the one on screen in the card's
// amber, a ticked box on those answered. A click moves the form there.
export function ConversationAskTabs({ tabs, onPick }: { tabs: AgentDialogTab[]; onPick: (index: number) => void }) {
  const last = tabs.length - 1;
  return (
    <div role="tablist" aria-label="Questions" className="flex flex-wrap gap-1">
      {tabs.map((tab, i) => {
        const Icon = i === last ? Check : tab.done ? SquareCheck : Square;
        return (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={tab.current}
            onClick={() => onPick(i)}
            className={`${TAB} ${tab.current ? ON : OFF}`}
          >
            <Icon size={13} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
