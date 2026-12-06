import { MessageSquare, SquareTerminal } from "lucide-react";
import { AgentMark } from "@/components/home/agent-mark";
import { AGENTS, CHAT_SESSIONS, type ChatAgent } from "./session-chat";

export type PaneView = "terminal" | "chat";

const VIEWS: { view: PaneView; label: string; icon: typeof SquareTerminal }[] = [
  { view: "terminal", label: "Terminal", icon: SquareTerminal },
  { view: "chat", label: "Chat", icon: MessageSquare },
];

// lpm's strip over an agent tab: the session's tabs, and at the right the
// switch between its terminal and its chat.
export function LpmTabBar({
  agent,
  onAgent,
  view,
  onView,
}: {
  agent: ChatAgent;
  onAgent: (agent: ChatAgent) => void;
  view: PaneView;
  onView: (view: PaneView) => void;
}) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-1 border-b border-[#2a2a2a] bg-[#1e1e1e] px-2">
      {AGENTS.map((tab) => (
        <button
          key={tab}
          type="button"
          aria-pressed={agent === tab}
          onClick={() => onAgent(tab)}
          className="flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[12.5px] font-medium text-[#919191] transition-colors hover:text-[#e5e5e5] aria-pressed:bg-[#2c2c2c] aria-pressed:text-[#e5e5e5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <AgentMark agent={tab} className="h-3.5 w-3.5" />
          {CHAT_SESSIONS[tab].name}
        </button>
      ))}
      <span className="flex-1" />
      <div role="group" aria-label="View" className="flex shrink-0 gap-0.5 rounded-lg bg-[#262626] p-0.5">
        {VIEWS.map(({ view: side, label, icon: Icon }) => (
          <button
            key={side}
            type="button"
            aria-pressed={view === side}
            onClick={() => onView(side)}
            aria-label={label}
            className="flex h-[26px] items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[#919191] transition-colors hover:text-[#e5e5e5] aria-pressed:bg-[#3a3a3a] aria-pressed:text-[#e5e5e5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <Icon className="h-[13px] w-[13px]" aria-hidden />
            <span aria-hidden className="hidden sm:inline">
              {label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
