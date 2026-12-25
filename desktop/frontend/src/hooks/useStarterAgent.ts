import { useEffect, useMemo, useState } from "react";
import { launchpadTabs, loadLaunchpadAction, type LaunchpadOption } from "../launchpadAgentActions";
import type { SavedLayoutTab } from "../savedLayouts";
import { AI_CLI_OPTIONS, type ActionInfo } from "../types";
import { aiAvailability, checkAICLIs } from "./useAIPicker";

const tabOf = ({ label, agent, action }: LaunchpadOption): SavedLayoutTab =>
  action
    ? { label, actionName: action.name, emoji: action.emoji, color: action.color }
    : { label: AI_CLI_OPTIONS.find((o) => o.value === agent)?.label ?? label, agent };

/** The tab a starter layout opens its agent in: the one last started here, else
 *  the project's first, else a CLI that's installed. Undefined until it's known,
 *  null when there is none. */
export function useStarterAgent(projectName: string, actions: ActionInfo[]): SavedLayoutTab | null | undefined {
  const options = useMemo(
    () => launchpadTabs(actions, projectName, { skipOwnTasks: true }).flatMap((t) => t.options),
    [actions, projectName],
  );
  const own = options.some((o) => o.action);
  const [installed, setInstalled] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    if (own) return;
    let live = true;
    checkAICLIs(projectName)
      .then(aiAvailability)
      .catch(() => ({}))
      .then((found) => live && setInstalled(found));
    return () => {
      live = false;
    };
  }, [own, projectName]);
  return useMemo(() => {
    if (!own && !installed) return undefined;
    const usable = own ? options : options.filter((o) => installed?.[o.agent]);
    const last = loadLaunchpadAction();
    const option = usable.find((o) => o.id === last) ?? usable[0];
    return option ? tabOf(option) : null;
  }, [own, options, installed]);
}
