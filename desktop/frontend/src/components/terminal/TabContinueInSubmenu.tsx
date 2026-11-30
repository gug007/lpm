import { Forward } from "lucide-react";
import type { AICLI } from "../../types";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";
import { TabAgentList } from "./TabAgentList";

interface TabContinueInSubmenuProps {
  targets: AICLI[];
  onPick: (agent: AICLI) => void;
  onClose: () => void;
}

/** "Continue in ▸" for a Claude or Codex tab: the other agents its
 *  conversation can move to, through session memory. */
export function TabContinueInSubmenu({ targets, onPick, onClose }: TabContinueInSubmenuProps) {
  return (
    <ContextMenuSubmenu label="Continue in" icon={<Forward size={12} />}>
      <TabAgentList agents={targets} onPick={onPick} onClose={onClose} />
    </ContextMenuSubmenu>
  );
}
