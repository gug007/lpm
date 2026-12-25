import { toast } from "../notifications/toast";
import { notifyUnattended } from "../projectNotifyGate";
import { useAppStore } from "../store/app";
import type { ScheduledPrompt } from "../store/sendLater";
import type { TerminalTargetInfo } from "../store/terminalTargets";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { openingToastId } from "./actions";
import { promptPreview } from "./preview";
import { toastProject } from "../toastProject";
import { tabHomeName } from "../components/ProjectNameDisplay";

function projectTitle(projectName: string): string {
  return tabHomeName(projectName, useAppStore.getState().projects);
}

export function announceSent(item: ScheduledPrompt, target: TerminalTargetInfo): void {
  const label = target.label || item.terminalLabel || "the terminal";
  const preview = promptPreview(item.text);
  const project = item.projectName === GLOBAL_TERMINALS_KEY ? undefined : toastProject(item.projectName);
  toast.dismiss(openingToastId(item));
  toast.success(`Sent to ${label}`, {
    description: preview,
    event: "sendLater",
    project,
    action: {
      label: "Open",
      onClick: () => useAppStore.getState().focusProjectTerminal(item.projectName, target.id),
    },
  });
  notifyUnattended(`Sent to ${label} · ${projectTitle(item.projectName)}`, preview, "sendLater", project);
}

export { announceMissed } from "./missedNotice";
