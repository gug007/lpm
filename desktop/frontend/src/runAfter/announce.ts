import { toast } from "../notifications/toast";
import type { NotificationEvent } from "../notifications/types";
import { notifyUnattended } from "../projectNotifyGate";
import { useAppStore } from "../store/app";
import { toastProject } from "../toastProject";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import type { RunAfterWait } from "./types";

function projectTitle(projectName: string): string {
  return displayNameForProjectName(projectName, useAppStore.getState().projects);
}

function eventOf(wait: RunAfterWait): NotificationEvent {
  return wait.on === "ciPassed" ? "ci" : "automation";
}

/** "CI passed on main.", "Claude finished in Fix the login." */
export function happenedText(wait: Pick<RunAfterWait, "on" | "label" | "target">): string {
  if (wait.on === "ciPassed") return `CI passed on ${wait.target}.`;
  return `${wait.label.replace(/ finishes\b/, " finished")}.`;
}

// Away from the window, the news comes as a banner too.
function banner(title: string, body: string, wait: RunAfterWait) {
  if (typeof document !== "undefined" && document.hasFocus()) return;
  notifyUnattended(title, body, eventOf(wait), toastProject(wait.project));
}

export function announceStarted(wait: RunAfterWait): void {
  const title = `${wait.actionLabel} started`;
  const body = happenedText(wait);
  toast.success(title, {
    description: body,
    tag: projectTitle(wait.project),
    event: eventOf(wait),
    project: toastProject(wait.project),
  });
  banner(`${title} · ${projectTitle(wait.project)}`, body, wait);
}

export function announceFailed(
  wait: RunAfterWait,
  reason: string,
  ways: { runAnyway: () => void; waitAgain?: () => void },
): void {
  const title = `${wait.actionLabel} didn't run`;
  toast.error(title, {
    description: reason,
    tag: projectTitle(wait.project),
    event: eventOf(wait),
    project: toastProject(wait.project),
    action: ways.waitAgain ? { label: "Wait for the next run", onClick: ways.waitAgain } : undefined,
    actions: [{ label: "Run anyway", onClick: ways.runAnyway }],
  });
  banner(`${title} · ${projectTitle(wait.project)}`, reason, wait);
}
