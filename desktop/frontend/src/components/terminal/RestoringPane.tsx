import { filesTabLabel, terminalDisplayLabel } from "../../paneTree";
import { useDelayedFlag } from "../../hooks/useDelayedFlag";
import type { RestoringTabs } from "../../hooks/terminals/restoringTabs";
import { peerSlugOf } from "../../peer/markers";
import { AddTerminalButton } from "./AddTerminalButton";
import { HeaderTab } from "./HeaderTab";
import { RestoringNote } from "./RestoringNote";
import { TabIcon } from "./TabIcon";
import type { ComponentProps } from "react";

// Terminals on this computer are back sooner than a note about them can be read.
const NOTE_DELAY_MS = 250;

interface RestoringPaneProps {
  projectName: string;
  restoring: RestoringTabs;
  // What + does; a tab opened from here lands after the saved ones.
  add: ComponentProps<typeof AddTerminalButton>;
}

/** A project's saved tabs by name, each dimmed until its terminal is back. */
export function RestoringPane({ projectName, restoring, add }: RestoringPaneProps) {
  const showNote = useDelayedFlag(true, NOTE_DELAY_MS);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-t border-x border-[var(--border)]">
      <div className="flex items-center gap-0.5 border-b-1 border-b-[var(--terminal-header-hover)] bg-[var(--terminal-header)] px-2 py-1">
        <div inert className="flex min-w-0 items-center gap-0.5 overflow-hidden">
          {restoring.tabs.map((tab) => (
            <div
              key={tab.id}
              data-restoring={!restoring.ready.has(tab.id) || undefined}
              className="shrink-0 transition-opacity duration-200 data-[restoring]:opacity-50"
            >
              <HeaderTab
                label={tab.kind === "files" ? filesTabLabel(tab, false) : terminalDisplayLabel(tab)}
                icon={<TabIcon tab={tab} />}
                active={tab.id === restoring.activeId}
                pinned={tab.pinned}
                color={tab.color}
                onClick={() => {}}
              />
            </div>
          ))}
        </div>
        <AddTerminalButton {...add} />
      </div>
      <div className="terminal-surface flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
        {showNote && <RestoringNote count={restoring.tabs.length} peerSlug={peerSlugOf(projectName)} />}
      </div>
    </div>
  );
}
