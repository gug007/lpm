import { ChevronRight } from "lucide-react";
import { trayTally, type TrayAgent } from "../../conversation/agentsTray";
import { ConversationMark } from "./ConversationMark";
import { ConversationStepClock } from "./ConversationStepClock";
import { TRAY_LINE, trayTone } from "./ConversationTrayRow";

// The list folded to one line: whose chat shows, main or an agent, how many
// work and are back, a mark for every agent, and the time since the first was
// sent.
export function ConversationTrayFold({
  agents,
  open,
  since,
  onUnfold,
}: {
  agents: TrayAgent[];
  /** The agent whose own chat shows, or null for main. */
  open: TrayAgent | null;
  since?: number;
  onUnfold: () => void;
}) {
  const tally = trayTally(agents);
  return (
    <button
      type="button"
      data-tray-line
      aria-expanded="false"
      aria-label={`Show the agents: ${tally}`}
      onClick={onUnfold}
      className={`${TRAY_LINE} h-[26px]`}
    >
      {open ? (
        <ConversationMark tone={trayTone(open.state)} />
      ) : (
        <span aria-hidden="true" className="flex w-3 shrink-0 justify-center text-[10px] text-[var(--text-secondary)]">
          ●
        </span>
      )}
      <span className="min-w-0 shrink truncate font-semibold text-[var(--text-primary)]">{open?.name ?? "main"}</span>
      <span className="min-w-0 truncate text-[var(--text-muted)]">· {tally}</span>
      <span aria-hidden="true" className="ml-1 flex shrink-0 items-center gap-[3px]">
        {agents.map((agent) => (
          <ConversationMark key={agent.id} tone={trayTone(agent.state)} />
        ))}
      </span>
      {since !== undefined && <ConversationStepClock since={since} className="ml-auto text-xs" />}
      <ChevronRight
        size={14}
        aria-hidden="true"
        className={`${since === undefined ? "ml-auto" : ""} shrink-0 text-[var(--text-muted)]`}
      />
    </button>
  );
}
