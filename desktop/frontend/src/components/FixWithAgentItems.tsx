import { useMemo } from "react";
import { launchpadTabs, type LaunchpadOption, type LaunchpadTab } from "../launchpadAgentActions";
import { useAppStore } from "../store/app";
import type { AICLI } from "../types";
import { LaunchpadMark } from "./LaunchpadMark";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";

/** A checks menu's "Fix with …" rows, or another `verb`'s: every agent the
 *  project's empty launchpad offers, less the actions that start on a task of
 *  their own, or only those in `tabs`. A
 *  header split button or menu is one row whose submenu holds its items; a
 *  split's row itself runs the item its button leads with. */
export function FixWithAgentItems({
  projectName,
  onFix,
  description,
  verb = "Fix with",
  note,
  tabs: given,
}: {
  projectName: string;
  onFix: (option: LaunchpadOption) => void;
  /** What a picked agent is handed, under the row or as its tooltip. */
  description: string;
  verb?: string;
  /** A few muted words at the end of each row, such as where it opens. */
  note?: string;
  tabs?: LaunchpadTab[];
}) {
  const actions = useAppStore((s) => s.projects.find((p) => p.name === projectName)?.actions);
  const tabs = useMemo(
    () => given ?? launchpadTabs(actions ?? [], projectName, { skipOwnTasks: true }),
    [given, actions, projectName],
  );
  const only = tabs.length === 1 && tabs[0].options.length === 1;
  const trailing = note && <span className="text-[10px]">{note}</span>;
  const mark = (agent: AICLI, emoji: string | undefined) => <LaunchpadMark agent={agent} emoji={emoji} size={12} />;

  return (
    <>
      {tabs.map((tab) => {
        if (tab.options.length === 1) {
          const [option] = tab.options;
          return (
            <ContextMenuItem
              key={tab.key}
              icon={mark(option.agent, option.emoji)}
              label={`${verb} ${option.label}`}
              description={only ? description : undefined}
              title={only ? undefined : description}
              trailing={trailing}
              onClick={() => onFix(option)}
            />
          );
        }
        const lead = tab.primary;
        return (
          <ContextMenuSubmenu
            key={tab.key}
            icon={mark((lead ?? tab.options[0]).agent, (lead ?? tab).emoji)}
            label={`${verb} ${lead?.label ?? tab.label}`}
            note={trailing}
            onActivate={lead ? () => onFix(lead) : undefined}
          >
            {tab.options.map((option) => (
              <ContextMenuItem
                key={option.id}
                icon={mark(option.agent, option.emoji)}
                label={option.label}
                onClick={() => onFix(option)}
              />
            ))}
          </ContextMenuSubmenu>
        );
      })}
    </>
  );
}
