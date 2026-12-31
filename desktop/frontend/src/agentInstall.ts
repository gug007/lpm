import { agentName } from "./agentHandoff";
import { launchpadHistoryKey, launchpadInputId } from "./composerLaunch";
import { toast } from "./notifications/toast";
import { useAppStore } from "./store/app";
import { hasComposerText } from "./store/composerDrafts";
import { seedLaunchpad } from "./store/launchpadSeed";
import { machineOf } from "./peer/markers";
import { readMissingAgents } from "./store/missingAgents";

// Only while an install lpm started is under way, and only while the window shows.
const CHECK_MS = 3_000;
const GIVE_UP_MS = 20 * 60_000;

const watching = new Map<string, () => void>();
// The new tab boxes on screen, by project: one shows its Start turning on, so
// nothing else has to say the agent is there.
const boxes = new Map<string, number>();

export function newTabBoxShown(projectName: string): () => void {
  boxes.set(projectName, (boxes.get(projectName) ?? 0) + 1);
  return () => void boxes.set(projectName, (boxes.get(projectName) ?? 1) - 1);
}

// Looks for `agent` until its install, run in one of the project's tabs, is done.
export function watchAgentInstall(projectName: string, agent: string): void {
  const key = `${machineOf(projectName)}:${agent}`;
  watching.get(key)?.();
  const startedAt = Date.now();
  let asking = false;
  const stop = () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", look);
    watching.delete(key);
  };
  const look = async () => {
    if (asking || document.visibilityState !== "visible") return;
    asking = true;
    const missing = await readMissingAgents(projectName);
    asking = false;
    if (watching.get(key) !== stop) return;
    if (missing && !missing.some((m) => m.agent === agent)) {
      stop();
      sayInstalled(projectName, agent);
    } else if (Date.now() - startedAt > GIVE_UP_MS) {
      stop();
    }
  };
  const timer = setInterval(look, CHECK_MS);
  document.addEventListener("visibilitychange", look);
  watching.set(key, stop);
}

function sayInstalled(projectName: string, agent: string): void {
  if (boxes.get(projectName)) return;
  const waits = hasComposerText(launchpadInputId(projectName), launchpadHistoryKey(projectName));
  toast.success(`${agentName(agent)} is installed`, {
    description: waits ? "The task you wrote is still in the new tab box." : undefined,
    action: {
      label: waits ? "Open it" : "New tab",
      onClick: () => {
        useAppStore.getState().selectProject(projectName);
        seedLaunchpad(projectName, agent, "");
      },
    },
  });
}
