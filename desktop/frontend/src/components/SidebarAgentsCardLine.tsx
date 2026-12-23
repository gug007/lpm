import { Pin } from "lucide-react";
import type { OpenAgentLine } from "../openAgentLines";
import { agentNameTone } from "../sidebarAgents";
import { XIcon } from "./icons";
import { SidebarAgentEnd } from "./SidebarAgentEnd";

interface SidebarAgentsCardLineProps {
  line: OpenAgentLine;
  known: boolean;
  onOpen: () => void;
  onCloseTab: () => void;
}

/** One open agent in its project's card, wearing its state the way its row in
 *  the sidebar does. A pinned tab keeps its pin where the others have their
 *  close button. */
export function SidebarAgentsCardLine({ line, known, onOpen, onCloseTab }: SidebarAgentsCardLineProps) {
  const row = known ? line.row : undefined;
  const tone = (row && agentNameTone(row)) || "text-[var(--text-muted)] group-hover/line:text-[var(--text-primary)]";
  return (
    <div className="group/line flex h-8 items-center gap-2 pl-3 pr-2 hover:bg-[var(--bg-hover)]">
      <button
        type="button"
        onClick={onOpen}
        title={known ? `${line.title} — ${line.word}` : line.title}
        className="flex h-full min-w-0 flex-1 items-center gap-2 text-left text-[12px] text-[var(--text-muted)]"
      >
        <span className={`min-w-0 flex-1 truncate ${tone}`}>{line.title}</span>
        {row && row.state !== "idle" && <SidebarAgentEnd agent={row} />}
      </button>
      {line.pinned ? (
        <span title="Pinned" className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--text-muted)]">
          <Pin size={11} aria-label="Pinned" />
        </span>
      ) : (
        <button
          type="button"
          onClick={onCloseTab}
          aria-label={`Close ${line.title}`}
          title="Close"
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      )}
    </div>
  );
}
