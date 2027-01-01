import { actionTextColor } from "../actionColors";
import { useTabAgentStatus } from "../hooks/useTabAgentStatus";
import { useAppStore } from "../store/app";
import { useTerminalCommands } from "../store/terminalCommands";
import { listedCommand } from "../tabCommand";
import type { TabSwitchRow } from "../tabSwitcher";
import { GLOBAL_TERMINALS_KEY, GLOBAL_TERMINALS_LABEL } from "../terminals";
import { ProjectNameDisplay, findParentProject } from "./ProjectNameDisplay";
import { TabAgentState } from "./TabAgentState";
import { TabCommandState } from "./TabCommandState";
import { TabIcon } from "./terminal/TabIcon";

interface TabSwitcherRowProps {
  visit: TabSwitchRow;
  selected: boolean;
  // The paired machine the tab is on, for one that isn't here.
  computer?: string;
}

export function TabSwitcherRow({ visit, selected, computer }: TabSwitcherRowProps) {
  const projects = useAppStore((s) => s.projects);
  const project = projects.find((p) => p.name === visit.project);
  const agent = useTabAgentStatus(visit.project, visit.terminalId);
  const ran = useTerminalCommands((s) => (visit.terminalId ? s.byId[visit.terminalId] : undefined));
  const command = agent ? null : listedCommand(visit.label, ran);

  return (
    <div
      className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 ${
        selected ? "bg-[var(--bg-hover)] ring-1 ring-inset ring-[var(--accent-cyan)]/40" : ""
      }`}
    >
      <span
        className="flex w-4 shrink-0 items-center justify-center text-[var(--text-muted)] [&_svg]:h-4 [&_svg]:w-4"
        style={visit.color ? { color: actionTextColor(visit.color) } : undefined}
      >
        <TabIcon tab={{ id: visit.key, emoji: visit.emoji, color: visit.color }} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={`min-w-0 truncate text-sm ${
            selected ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
          }`}
        >
          {visit.label}
        </span>
        <span className="flex min-w-0 items-baseline gap-2 text-[11px] text-[var(--text-muted)]">
          <span className={command?.line ? "max-w-[60%] shrink-0 truncate" : "min-w-0 truncate"}>
            {visit.project === GLOBAL_TERMINALS_KEY ? (
              GLOBAL_TERMINALS_LABEL
            ) : project ? (
              <ProjectNameDisplay project={project} parent={findParentProject(project, projects)} />
            ) : (
              visit.project
            )}
          </span>
          {command?.line && (
            <span className="-ml-0.5 flex min-w-0 items-baseline gap-1.5">
              <span aria-hidden>·</span>
              <span className="min-w-0 truncate font-mono text-[10.5px] leading-none">{command.line}</span>
            </span>
          )}
          {computer && <span className="ml-auto shrink-0">{computer}</span>}
        </span>
      </span>
      {agent && <TabAgentState status={agent.status} seen={agent.seen} dot className="text-[11px] font-medium" />}
      {command && <TabCommandState mark={command.mark} since={command.since} />}
    </div>
  );
}
