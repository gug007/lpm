import { NotifyUnattended } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import type { NotificationEvent } from "../notifications/types";
import { useAppStore } from "../store/app";
import type { RunAfterWait } from "./types";

function projectTitle(projectName: string): string {
  const project = useAppStore.getState().projects.find((p) => p.name === projectName);
  return project?.label || projectName;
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
  void NotifyUnattended(title, body, eventOf(wait)).catch(() => {});
}

export function announceStarted(wait: RunAfterWait): void {
  const title = `${wait.actionLabel} started`;
  const body = happenedText(wait);
  toast.success(title, { description: body, tag: projectTitle(wait.project), event: eventOf(wait) });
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
    action: ways.waitAgain ? { label: "Wait for the next run", onClick: ways.waitAgain } : undefined,
    actions: [{ label: "Run anyway", onClick: ways.runAnyway }],
  });
  banner(`${title} · ${projectTitle(wait.project)}`, reason, wait);
}
