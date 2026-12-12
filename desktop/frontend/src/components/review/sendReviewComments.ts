import { providerMeta } from "../../agentStatus";
import { heldFromAgent } from "../../conversation/heldFromAgent";
import { copyToClipboard } from "../../copyToClipboard";
import { count } from "../../count";
import { toast } from "../../notifications/toast";
import { reviewPrompt } from "../../reviewComments";
import { useAppStore } from "../../store/app";
import { savedComments, sendSaved } from "../../store/reviewComments";
import { sendToTerminal, type TerminalTargetInfo } from "../../store/terminalTargets";

/** The tabs comments can go to: those with an agent still running. */
export function agentTargets(targets: readonly TerminalTargetInfo[] | undefined): TerminalTargetInfo[] {
  return (targets ?? []).filter((t) => !!t.agent && !t.ended);
}

export function targetName(target: TerminalTargetInfo): string {
  return target.label || providerMeta(target.agent ?? "unknown").short;
}

// The saved comments, as one prompt, into the agent's tab. Nothing goes to a tab
// whose agent has quit, where it would run as a command; and the comments stay
// until the prompt is on its way.
export function sendReviewComments(project: string, target: TerminalTargetInfo): boolean {
  const provider = target.agent ?? "unknown";
  const sent = sendSaved(project, (prompt) => {
    if (heldFromAgent({ projectName: project, terminalId: target.id, provider, launchCmd: undefined })) return false;
    if (sendToTerminal(project, target.id, prompt)) return true;
    toast.error("Couldn't send the comments", { description: "They're still here. Try again, or copy them." });
    return false;
  });
  if (sent === 0) return false;
  toast.success(`Sent ${count(sent, "comment", "comments")} to ${targetName(target)}`, {
    action: { label: "Show", onClick: () => useAppStore.getState().focusProjectTerminal(project, target.id) },
  });
  return true;
}

export async function copyReviewComments(project: string): Promise<void> {
  const saved = savedComments(project);
  if (saved.length > 0 && (await copyToClipboard(reviewPrompt(saved)))) {
    toast.success(`Copied ${count(saved.length, "comment", "comments")} as a prompt`);
  }
}
