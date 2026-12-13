import { toast } from "../notifications/toast";
import { shortWhenLabel } from "../sendLater/time";
import { useAppStore } from "../store/app";
import { openTodosView } from "../store/todos";
import { dayLabel } from "../todoDay";
import { talkAgentLabel, talkProjectLabel, type TalkPlan, type TalkProjectOption, type TalkTab } from "./plan";
import { talkWhenText } from "./when";

// What the window says once a plan approved here has started. A copy shows up
// in the sidebar and services on their rows, so those go unsaid.
export function announceTalkRun(plan: TalkPlan, projects: TalkProjectOption[], tabs: TalkTab[]): void {
  const where = talkProjectLabel(plan.project, projects);
  if (plan.kind === "send") {
    const tab = tabs.find((t) => t.key === plan.tab);
    const name = tab?.label || talkAgentLabel(plan.agent);
    if (plan.when === "now") toast.success(`Sent to ${name}`, { description: where });
    else if (plan.when === "done") toast.success(`Sends to ${name} when its turn ends`, { description: where });
    else toast.success(`Scheduled for ${shortWhenLabel(plan.at, Date.now())}`, { description: `${name} · ${where}` });
    return;
  }
  if (plan.kind === "todo") {
    toast.success(plan.project ? `Saved to ${where}` : "Saved to the Inbox", {
      description: plan.nextOn ? `${plan.label} · comes up ${dayLabel(plan.nextOn, undefined, "short")}` : plan.label,
      action: { label: "Show", onClick: () => openTodosView() },
    });
    return;
  }
  if (plan.kind !== "agent") return;
  if (plan.when === "at") {
    toast.success("Saved as an automation", {
      description: `${talkWhenText(plan)} · ${where}`,
      action: {
        label: "Open",
        onClick: () => useAppStore.getState().openProjectDetailView(plan.project, "automations"),
      },
    });
    return;
  }
  if (plan.where === "here") toast.success(`Started ${talkAgentLabel(plan.agent)} in ${where}`);
}
