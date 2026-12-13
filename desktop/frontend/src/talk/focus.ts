import { useAppStore } from "../store/app";
import { useTerminalTargets } from "../store/terminalTargets";
import { getProjectTerminals } from "../terminals";
import type { TalkFocus } from "./plan";

// What's on screen as the sentence is said: the project open in the window
// and, when its active tab runs an agent, that tab. "Here" and "this agent"
// mean these.
export function talkFocus(): TalkFocus {
  const project = useAppStore.getState().selected ?? "";
  if (!project) return { project: "", tab: "" };
  const active = getProjectTerminals(project).activeTab ?? "";
  const tab = useTerminalTargets
    .getState()
    .byProject[project]?.find((t) => t.agent && !t.ended && (t.id === active || t.historyKey === active));
  return { project, tab: tab?.historyKey ?? "" };
}
