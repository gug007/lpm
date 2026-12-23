import { CreateProject } from "../../bridge/commands";
import { saveLaunchpadAction } from "../launchpadAgentActions";
import { toast } from "../notifications/toast";
import { addedMessage } from "../recentFolders";
import { agentLaunchAction } from "../remoteAgentTabs";
import { newTabAgent, startPromptInNewTab } from "../sendToNewTab";
import type { AICLI } from "../types";
import { useAppStore } from "./app";
import { adoptedProject, folderBaseName, type AdoptedProject } from "./adoptProject";

export type AddStep = "busy" | "done" | "failed";

// Adds the folders one after another. The project list is held until the last
// one lands, so the first-run screen stays up and shows each row finish; then
// the first project opens and the rest wait in the sidebar. Answers with the
// project it opened, if any.
export async function addRecentFolders(
  paths: string[],
  onStep: (path: string, step: AddStep) => void,
): Promise<string | null> {
  const store = useAppStore.getState();
  const release = store.holdProjectsRefresh();
  const added: { adopted: AdoptedProject; requested: string }[] = [];
  try {
    for (const path of paths) {
      onStep(path, "busy");
      const requested = folderBaseName(path);
      try {
        added.push({ adopted: adoptedProject(await CreateProject(requested, path), requested), requested });
        onStep(path, "done");
      } catch (err) {
        onStep(path, "failed");
        toast.error(`Couldn't add ${requested}: ${err}`);
      }
    }
  } finally {
    release();
  }
  if (added.length === 0) return null;
  await useAppStore.getState().refreshProjects();

  const note = useAppStore.getState().noteAdoption;
  let opened: string | null = null;
  for (const { adopted, requested } of added) {
    const quiet = added.length > 1 ? { ...adopted, services: [] } : adopted;
    if (!(await note(quiet, requested, ""))) opened ??= adopted.name;
  }
  if (added.length > 1) toast.success(addedMessage(added.map((a) => a.adopted.name)));
  if (opened) useAppStore.setState({ selected: opened, view: "projects" });
  return opened;
}

// The new project's launchpad remembers the agent as if it had been started
// there: by the project's own button for it, when it has one.
export async function startInRecentFolder(
  path: string,
  agent: AICLI,
  onStep: (path: string, step: AddStep) => void,
): Promise<void> {
  const project = await addRecentFolders([path], onStep);
  if (!project) return;
  const actions = useAppStore.getState().projects.find((p) => p.name === project)?.actions ?? [];
  saveLaunchpadAction(agentLaunchAction(actions, agent)?.name ?? agent);
  startPromptInNewTab(project, newTabAgent(agent).launch, "", {}, true);
}
