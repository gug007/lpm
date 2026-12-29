import { useAppStore } from "./store/app";
import { useAutomationOpen, type AutomationOpenRequest } from "./store/automationOpen";

/** Opens an automation where `request.host` says: that project's Automations
 *  tab, or the app-wide page. */
export function showAutomation(request: AutomationOpenRequest): void {
  useAutomationOpen.getState().open(request);
  const app = useAppStore.getState();
  if (request.host) app.openProjectDetailView(request.host, "automations");
  else app.setView("scheduled");
}
