import { TakeOpenLink } from "../bridge/commands";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { copyText } from "./components/files/fileActions";
import { EventsOn } from "../bridge/runtime";
import { toast } from "./notifications/toast";
import { useAppStore } from "./store/app";
import { seedLaunchpad } from "./store/launchpadSeed";
import { useTerminalTargets, type TerminalTargetInfo } from "./store/terminalTargets";
import { collectPersistedTabs, getProjectTerminals, GLOBAL_TERMINALS_KEY } from "./terminals";

// What an `lpm://` link asks for, as openlink.rs parses it.
export interface OpenLink {
  kind: "open" | "new";
  project: string;
  // The tab's persisted key: its live id changes with every launch.
  tab?: string;
  agent?: string;
  prompt?: string;
}

// Long enough for a project that wasn't open yet to bring its tabs back.
const TAB_WAIT_MS = 15_000;

export function projectLink(projectName: string): string {
  return `lpm://open?project=${encodeURIComponent(projectName)}`;
}

export function tabLink(projectName: string, historyKey: string): string {
  return `${projectLink(projectName)}&tab=${encodeURIComponent(historyKey)}`;
}

export function copyLink(link: string): Promise<void> {
  return copyText(link, "Link copied");
}

// Puts the tab `match` finds in `projectName` on screen. A project that wasn't
// open this session has no tabs to show until it opens, so this waits for its
// tab to come back; `onMissing` runs if it never does.
export function showTab(
  projectName: string,
  match: (tab: TerminalTargetInfo) => boolean,
  onMissing?: () => void,
): void {
  const app = useAppStore.getState();
  const find = () => useTerminalTargets.getState().byProject[projectName]?.find(match);
  const now = find();
  if (now) {
    app.focusProjectTerminal(projectName, now.id);
    return;
  }
  if (projectName === GLOBAL_TERMINALS_KEY) app.setView("terminals");
  else app.selectProject(projectName);
  let done = false;
  const finish = () => {
    done = true;
    unsubscribe();
    window.clearTimeout(timer);
  };
  const unsubscribe = useTerminalTargets.subscribe(() => {
    const tab = done ? undefined : find();
    if (!tab) return;
    finish();
    useAppStore.getState().focusProjectTerminal(projectName, tab.id);
  });
  const timer = window.setTimeout(() => {
    if (done) return;
    finish();
    onMissing?.();
  }, TAB_WAIT_MS);
}

/** Whether a tab is still there to show: open now, or among those its project
 *  brings back when it opens, the ones open on a connected computer included. */
export function useTabStays(projectName: string, historyKey: string): boolean {
  const live = useTerminalTargets((s) => s.byProject[projectName]?.some((tab) => tab.historyKey === historyKey));
  const project = useAppStore((s) => s.projects.find((p) => p.name === projectName));
  if (!historyKey || !(project || projectName === GLOBAL_TERMINALS_KEY)) return false;
  if (live !== undefined) return live;
  if (project?.tabs?.some((tab) => tab.key === historyKey)) return true;
  return collectPersistedTabs(getProjectTerminals(projectName).panes).some((tab) => tab.historyKey === historyKey);
}

export function openTab(projectName: string, label: string, historyKey: string): void {
  showTab(
    projectName,
    (tab) => tab.historyKey === historyKey,
    () => toast(`That tab is closed, so ${label} opened without it.`),
  );
}

export function openLink(link: OpenLink): void {
  const app = useAppStore.getState();
  const project = app.projects.find((p) => p.name === link.project);
  if (!project) {
    toast.error(`No project named “${link.project}” in lpm.`);
    return;
  }
  const label = displayNameForProjectName(project.name, app.projects);
  if (link.kind === "new") {
    app.selectProject(project.name);
    seedLaunchpad(project.name, link.agent ?? "", link.prompt ?? "");
    return;
  }
  if (link.tab) openTab(project.name, label, link.tab);
  else app.selectProject(project.name);
}

async function takeWaiting(): Promise<void> {
  try {
    const link = (await TakeOpenLink()) as OpenLink | null;
    if (link) openLink(link);
  } catch {
    /* an older backend has no links to hand over */
  }
}

// Main window only: it is the one that shows projects. A link that launched
// lpm is already waiting by the time this runs.
export function startOpenLinks(): () => void {
  void takeWaiting();
  return EventsOn("open-link", () => void takeWaiting());
}
