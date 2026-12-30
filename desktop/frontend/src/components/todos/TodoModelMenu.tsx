import { ChevronDown } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { useAgentModelCatalog } from "../../hooks/useAgentModelCatalog";
import { newTabModelLabel, type NewTabPick } from "../../newTabPick";
import { LaunchpadFooterMenu } from "../project-detail/LaunchpadFooterMenu";
import { LauncherModelChoices } from "../terminal/LauncherModelChoices";

interface TodoModelMenuProps {
  pick: NewTabPick;
  onChange: (pick: NewTabPick) => void;
  projectName: string;
}

const PANEL_WIDTH = 300;

// The model and level a to-do's agent starts on, in the + popup's menu; nothing
// for an agent without models to pick.
export function TodoModelMenu({ pick, onChange, projectName }: TodoModelMenuProps) {
  useAgentModelCatalog(projectName);
  const summary = newTabModelLabel(pick);
  if (!summary) return null;
  const agent = agentName(pick.agent);
  return (
    <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
      <span className="w-14 shrink-0">Model</span>
      <LaunchpadFooterMenu
        width={PANEL_WIDTH}
        label={`${agent} model and level`}
        triggerLabel={`${agent} model and level: ${summary}`}
        triggerClassName="h-auto! min-w-0 flex-1 rounded-md! border border-[var(--border)] bg-[var(--bg-primary)] py-1.5 pl-2.5! hover:border-[var(--text-muted)] hover:bg-[var(--bg-primary)]!"
        panelClassName="px-3 pb-3 pt-2.5"
        trigger={
          <>
            <span className="min-w-0 flex-1 truncate text-left text-xs text-[var(--text-primary)]">{summary}</span>
            <ChevronDown size={13} className="shrink-0 text-[var(--text-muted)]" />
          </>
        }
      >
        <LauncherModelChoices pick={pick} onChange={onChange} projectName={projectName} />
      </LaunchpadFooterMenu>
    </div>
  );
}
