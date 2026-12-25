import { useMemo, useRef, useState } from "react";
import { ChevronDown, Play } from "lucide-react";
import { useInstalledAgents } from "../../hooks/useInstalledAgents";
import type { LaunchpadOption } from "../../launchpadAgentActions";
import { continueSession, continueTabs, preferredContinueOption } from "../../memoryContinue";
import { useAppStore } from "../../store/app";
import { AI_CLI_OPTIONS, type MemorySession } from "../../types";
import { FixWithAgentItems } from "../FixWithAgentItems";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { ContextMenuShell } from "../ui/ContextMenuShell";

const PART = `flex h-7 items-center text-xs font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-primary)] ${BTN_PRIMARY_TONE}`;

/** "Continue in …": opens an agent in a new tab that goes on from this session,
 *  the project's other agents behind the arrow. In a narrow bar it is just
 *  "Continue". */
export function ContinueSessionButton({ projectName, session }: { projectName: string; session: MemorySession }) {
  const [choosing, setChoosing] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const installed = useInstalledAgents(projectName);
  const actions = useAppStore((s) => s.projects.find((p) => p.name === projectName)?.actions);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- continueTabs reads the actions from the store
  const tabs = useMemo(() => continueTabs(projectName, installed), [projectName, installed, actions]);
  const lead = preferredContinueOption(projectName, tabs);

  if (!lead) {
    const agents = AI_CLI_OPTIONS.map((o) => o.label);
    const reason = `Install ${agents.slice(0, -1).join(", ")} or ${agents.at(-1)} to continue this session`;
    return (
      <span title={reason} className="shrink-0">
        <button type="button" disabled aria-label={`Continue. ${reason}`} className={`${PART} rounded-md px-3 opacity-40`}>
          Continue
        </button>
      </span>
    );
  }

  const several = tabs.flatMap((t) => t.options).length > 1;
  const start = (option: LaunchpadOption) => {
    setChoosing(false);
    continueSession(projectName, option, session);
  };

  return (
    <div ref={groupRef} className="flex shrink-0">
      <button
        type="button"
        onClick={() => start(lead)}
        aria-label={`Continue in ${lead.label}`}
        title={`Open ${lead.label} in a new tab that starts from this session`}
        className={`${PART} gap-1.5 whitespace-nowrap pl-2.5 pr-2.5 ${several ? "rounded-l-md" : "rounded-md"}`}
      >
        <Play size={12} strokeWidth={2} aria-hidden />
        <span>
          Continue
          <span className="@max-[26rem]/membar:hidden">
            {" in "}
            <span className="inline-block max-w-[10rem] truncate align-bottom">{lead.label}</span>
          </span>
        </span>
      </button>
      {several && (
        <button
          type="button"
          onClick={() => setChoosing((v) => !v)}
          aria-label="Continue in another agent"
          aria-haspopup="menu"
          aria-expanded={choosing}
          title="Continue in another agent"
          className={`${PART} rounded-r-md border-l border-[var(--bg-primary)]/25 px-1.5`}
        >
          <ChevronDown size={12} aria-hidden />
        </button>
      )}
      {choosing && groupRef.current && (
        <ContextMenuShell anchor={groupRef.current} align="end" minWidth={200} onClose={() => setChoosing(false)}>
          <FixWithAgentItems
            projectName={projectName}
            tabs={tabs}
            verb="Continue in"
            description="Starts from this session"
            onFix={start}
          />
        </ContextMenuShell>
      )}
    </div>
  );
}
