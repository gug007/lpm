import { Check, MessageSquare } from "lucide-react";
import { agentTabViewChordLabel, setAgentTabView, useAgentTabView } from "../../conversation/agentTabView";
import { CHAT_DENSITIES, CHAT_DENSITY_LABEL, setChatDensity, useChatDensity } from "../../conversation/chatDensity";
import type { ChatDensity } from "../../store/settings";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";

const tick = (on: boolean) => <Check size={11} className={on ? "" : "opacity-0"} />;

// "View" on a Claude Code, Codex or OpenCode tab: its terminal, or its conversation, and
// how tight the conversation draws.
export function TabViewSubmenu({ onClose }: { onClose: () => void }) {
  const view = useAgentTabView();
  const density = useChatDensity();
  const pick = (next: "terminal" | "conversation") => {
    setAgentTabView(next);
    onClose();
  };
  const pickDensity = (next: ChatDensity) => {
    setChatDensity(next);
    if (view !== "conversation") setAgentTabView("conversation");
    onClose();
  };
  return (
    <ContextMenuSubmenu label="View" icon={<MessageSquare size={12} />}>
      <div className="min-w-40">
        <ContextMenuItem
          label="Terminal"
          icon={tick(view === "terminal")}
          checked={view === "terminal"}
          onClick={() => pick("terminal")}
        />
        <ContextMenuItem
          label="Chat"
          icon={tick(view === "conversation")}
          checked={view === "conversation"}
          shortcut={agentTabViewChordLabel()}
          onClick={() => pick("conversation")}
        />
        <ContextMenuSeparator />
        {CHAT_DENSITIES.map((option) => (
          <ContextMenuItem
            key={option}
            label={`${CHAT_DENSITY_LABEL[option]} chat`}
            icon={tick(density === option)}
            checked={density === option}
            onClick={() => pickDensity(option)}
          />
        ))}
      </div>
    </ContextMenuSubmenu>
  );
}
