import { MessageSquare, SquareTerminal } from "lucide-react";
import { agentTabViewChordLabel, setAgentTabView, useAgentTabView } from "../../conversation/agentTabView";
import type { AgentTabView } from "../../store/settings";
import { Tooltip } from "../ui/Tooltip";

const SIDES: { view: AgentTabView; label: string; icon: typeof SquareTerminal }[] = [
  { view: "terminal", label: "Terminal", icon: SquareTerminal },
  { view: "conversation", label: "Conversation", icon: MessageSquare },
];

// Right of a Claude Code or Codex tab's strip: its terminal or its
// conversation, the one showing lit.
export function ConversationViewToggle() {
  const view = useAgentTabView();
  return (
    <div
      role="group"
      aria-label="View"
      className="mr-1 flex shrink-0 items-center gap-0.5 rounded-[7px] bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] p-0.5"
    >
      {SIDES.map(({ view: side, label, icon: Icon }) => {
        const on = view === side;
        return (
          <Tooltip
            key={side}
            content={
              <>
                {on ? label : `Show the ${label.toLowerCase()}`}
                <span className="ml-1 opacity-70">{agentTabViewChordLabel()}</span>
              </>
            }
            side="bottom"
            align="end"
          >
            <button
              type="button"
              aria-pressed={on}
              aria-label={label}
              onClick={() => setAgentTabView(side)}
              className={`flex h-[22px] w-[26px] items-center justify-center rounded-[5px] transition-colors ${
                on
                  ? "bg-[var(--terminal-header-active)] text-[var(--terminal-tab-active)] shadow-sm"
                  : "text-[var(--terminal-header-text)] hover:text-[var(--terminal-tab-active)]"
              }`}
            >
              <Icon size={13} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
