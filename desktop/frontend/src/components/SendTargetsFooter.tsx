import type { AICLI } from "../types";
import { enterHint, tabHint } from "../shortcutHints";
import { BTN_PRIMARY } from "./ui/buttons";
import { SegmentedControl } from "./ui/SegmentedControl";

export interface NewTabAgentChoice {
  value: AICLI;
  label: string;
}

interface SendTargetsFooterProps {
  hint: string;
  // How many tabs are ticked. With any, the footer sends to all of them.
  ticked: number;
  busy: boolean;
  onSendTicked: () => void;
  // The agents a new tab can start, when there is more than one.
  agents: NewTabAgentChoice[];
  agent: AICLI;
  onAgent: (agent: AICLI) => void;
}

export function SendTargetsFooter({ hint, ticked, busy, onSendTicked, agents, agent, onAgent }: SendTargetsFooterProps) {
  return (
    <div className="flex h-9 items-center justify-between gap-2 border-t border-[var(--border)] pl-4 pr-2 text-[11px] text-[var(--text-muted)]">
      {ticked > 0 ? (
        <>
          <span className="truncate">{tabHint()} ticks a tab · click one to send only there</span>
          <button type="button" className={`${BTN_PRIMARY} h-6 shrink-0 py-0!`} disabled={busy} onClick={onSendTicked}>
            {`Send to ${ticked} ${ticked === 1 ? "tab" : "tabs"} ${enterHint()}`}
          </button>
        </>
      ) : (
        <>
          <span className="truncate">{hint}</span>
          {agents.length > 1 && (
            <span className="flex shrink-0 items-center gap-2">
              New tabs start
              <SegmentedControl ariaLabel="New tabs start" value={agent} options={agents} onChange={onAgent} compact />
            </span>
          )}
        </>
      )}
    </div>
  );
}
