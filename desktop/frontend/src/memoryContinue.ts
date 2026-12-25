import { fixTabs, preferredFixOption, startOption } from "./ciFix";
import type { LaunchpadOption, LaunchpadTab } from "./launchpadAgentActions";
import { readLocalJson, writeLocalJson } from "./localJson";
import { continueFromMemory } from "./terminalMemory";
import type { MemorySession } from "./types";

const KEY = "lpm:memory-continue:v1";

interface Pick {
  id: string;
  agent: string;
}

const loadPicks = () =>
  readLocalJson<Record<string, Pick | undefined>>(
    KEY,
    (saved) => (saved && typeof saved === "object" ? (saved as Record<string, Pick>) : undefined),
    {},
  );

function savePick(projectName: string, { id, agent }: LaunchpadOption): void {
  writeLocalJson(KEY, { ...loadPicks(), [projectName]: { id, agent } });
}

/** What a session can continue in: the agents the project's empty launchpad
 *  offers, less those its computer doesn't have. */
export function continueTabs(projectName: string, installed: Record<string, boolean>): LaunchpadTab[] {
  return fixTabs(projectName).filter((tab) => tab.options.some((o) => o.action || installed[o.agent] !== false));
}

/** The agent the button starts: the one a session of this project last
 *  continued in, else the one lpm's other "new tab" buttons start here. */
export function preferredContinueOption(projectName: string, tabs: LaunchpadTab[]): LaunchpadOption | null {
  const all = tabs.flatMap((t) => t.options);
  const last = loadPicks()[projectName];
  return (
    (last && (all.find((o) => o.id === last.id) ?? all.find((o) => o.agent === last.agent))) ||
    preferredFixOption(tabs)
  );
}

/** Opens the agent in a new tab of the project, told to read the session and go
 *  on from where it stopped. */
export function continueSession(projectName: string, option: LaunchpadOption, session: MemorySession): void {
  savePick(projectName, option);
  startOption(projectName, option, continueFromMemory(option.agent, session, "The work so far is saved in"));
}
