import { fixTabs, preferredFixOption, saveFixPick, startOption, unattendedTabs } from "../../ciFix";
import { launchpadTabs, type LaunchpadOption } from "../../launchpadAgentActions";
import { collectPersistedTabs, getProjectTerminals } from "../../terminals";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";

const OPEN_WAIT_MS = 30_000;

/** The project's agents a pick can start as they are, the one last used first.
 *  Bare CLIs when it has none of its own that open without asking something. */
export function pickStarts(projectName: string, installed: Record<string, boolean>): LaunchpadOption[] {
  const own = unattendedTabs(fixTabs(projectName), installed);
  const tabs = own.length > 0 ? own : unattendedTabs(launchpadTabs([], projectName), installed);
  const first = preferredFixOption(tabs);
  const options = tabs.flatMap((tab) => tab.options);
  return first ? [first, ...options.filter((o) => o !== first)] : options;
}

/** The tabs a project not opened yet brings back with it. */
const savedKeys = (projectName: string) =>
  new Set(collectPersistedTabs(getProjectTerminals(projectName).panes).map((t) => t.historyKey));

const tabsOf = (projectName: string) => useTerminalTargets.getState().byProject[projectName] ?? [];

/** Opens `option`'s agent in a new tab, on screen, and answers with that tab.
 *  Null when none has opened, which says why by itself. */
export function openAgentTab(projectName: string, option: LaunchpadOption): Promise<TerminalTargetInfo | null> {
  const before = new Set(tabsOf(projectName).map((t) => t.id));
  const saved = savedKeys(projectName);
  const opened = () => tabsOf(projectName).find((t) => !before.has(t.id) && !saved.has(t.historyKey)) ?? null;
  saveFixPick(option);
  return new Promise((resolve) => {
    const settle = (tab: TerminalTargetInfo | null) => {
      stop();
      clearTimeout(timer);
      resolve(tab);
    };
    const stop = useTerminalTargets.subscribe(() => {
      const tab = opened();
      if (tab) settle(tab);
    });
    const timer = setTimeout(() => settle(null), OPEN_WAIT_MS);
    startOption(projectName, option);
  });
}
