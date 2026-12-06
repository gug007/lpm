import { NotifyUnattended } from "../bridge/commands";
import type { NotificationEvent, ToastProject } from "./notifications/types";
import { allowsNews, projectPolicy } from "./projectNotify";
import { getSettings } from "./store/settings";

/** Whether news about `project` may be told now: under "only when it needs
 *  me", just what `needsYou`. */
export function projectAllows(project: ToastProject, needsYou: boolean): boolean {
  return allowsNews(projectPolicy(getSettings().projectNotify, project.name, project.original), needsYou, Date.now());
}

/** A banner for while the window is away, unless the project it's about is
 *  quieted. */
export function notifyUnattended(title: string, body: string, event: NotificationEvent, project?: ToastProject): void {
  if (project && !projectAllows(project, false)) return;
  void NotifyUnattended(title, body, event).catch(() => {});
}
