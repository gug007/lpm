import { useRef, useState } from "react";
import { shortAgent } from "../../agentHandoff";
import type { MemoryTab } from "../../hooks/useMemoryTabs";
import { revealTerminal } from "../../revealTerminal";
import type { AICLI } from "../../types";
import { LaunchpadMark } from "../LaunchpadMark";
import { BTN_ON_NOTE } from "../ui/buttons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";

const show = ({ project, tab }: MemoryTab) => void revealTerminal(project, tab.id);
const mark = ({ tab }: MemoryTab) => <LaunchpadMark agent={tab.agent as AICLI} size={14} />;

function whoHasIt(tabs: MemoryTab[]): string {
  const working = tabs.some((t) => t.working);
  if (tabs.length > 1) return working ? `${tabs.length} agents are working on this now` : `${tabs.length} agents have this open`;
  const [{ tab, copy }] = tabs;
  return `${shortAgent(tab.agent!)} ${working ? "is working on this now" : "has this open"}${copy ? ` in ${copy}` : ""}`;
}

/** Which open tabs keep a session, and the way to them: a second agent started
 *  on the same work would write to the same log. */
export function SessionTabs({ tabs, className = "" }: { tabs: MemoryTab[]; className?: string }) {
  const [listed, setListed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const several = tabs.length > 1;
  return (
    <div className={`flex items-center gap-[7px] text-xs text-[var(--text-secondary)] ${className}`}>
      <span className="shrink-0">{mark(tabs[0])}</span>
      <span className="min-w-0 flex-1 truncate">{whoHasIt(tabs)}</span>
      <button
        ref={button}
        type="button"
        onClick={() => (several ? setListed((v) => !v) : show(tabs[0]))}
        aria-haspopup={several ? "menu" : undefined}
        aria-expanded={several ? listed : undefined}
        className={`${BTN_ON_NOTE} py-1! px-2.5!`}
      >
        {several ? "Show tabs" : "Go to tab"}
      </button>
      {listed && button.current && (
        <ContextMenuShell anchor={button.current} align="end" minWidth={220} onClose={() => setListed(false)}>
          {tabs.map((t) => (
            <ContextMenuItem
              key={t.tab.id}
              icon={mark(t)}
              label={t.tab.label}
              description={t.copy || undefined}
              onClick={() => {
                setListed(false);
                show(t);
              }}
            />
          ))}
        </ContextMenuShell>
      )}
    </div>
  );
}
