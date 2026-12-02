import type { ReactNode } from "react";
import { useAppStore } from "../store/app";
import { derivePaneStatus } from "../hooks/usePaneStatus";
import { AGENT_STATE_TONE } from "../agentStatus";
import { PAUSED_TONE } from "../agentPause";

interface MentionAgentNameProps {
  projectName: string;
  terminalId: string;
  // Layout and type only: the colour is the agent's state.
  className: string;
  children: ReactNode;
}

// An "@" menu agent's name, toned by what its agent is doing as the sidebar's
// rows are: a shimmer while it works, an amber pulse while it needs you, blue
// once done. Read live rather than from the menu's items, so a turn that ends
// while the menu is open shows without rebuilding the list (which would close
// an open flyout).
export function MentionAgentName({ projectName, terminalId, className, children }: MentionAgentNameProps) {
  const tone = useAppStore((s) => {
    const entries = s.projects.find((p) => p.name === projectName)?.statusEntries;
    const status = derivePaneStatus(entries, Date.now()).agents.get(terminalId);
    if (!status) return "text-[var(--text-primary)]";
    return status.pause ? PAUSED_TONE : AGENT_STATE_TONE[status.state];
  });
  return <span className={`${className} ${tone}`}>{children}</span>;
}
