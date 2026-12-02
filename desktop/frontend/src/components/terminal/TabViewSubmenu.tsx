import { Check, MessageSquare } from "lucide-react";
import { agentTabViewChordLabel, setAgentTabView, useAgentTabView } from "../../conversation/agentTabView";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";

const tick = (on: boolean) => <Check size={11} className={on ? "" : "opacity-0"} />;

// "View" on a Claude Code or Codex tab: its terminal, or its conversation.
export function TabViewSubmenu({ onClose }: { onClose: () => void }) {
  const view = useAgentTabView();
  const pick = (next: "terminal" | "conversation") => {
    setAgentTabView(next);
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
          label="Conversation"
          icon={tick(view === "conversation")}
          checked={view === "conversation"}
          shortcut={agentTabViewChordLabel()}
          onClick={() => pick("conversation")}
        />
      </div>
    </ContextMenuSubmenu>
  );
}
