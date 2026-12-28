import type { AgentSessionRef } from "../../agentSession";
import type { ToolItem } from "../../conversation/types";
import { copyToClipboard } from "../../copyToClipboard";
import { toast } from "../../notifications/toast";
import { wholeStep } from "./wholeStep";

/** Copies all of the command a step ran: its line may say what it was for, or
 *  only how it starts. */
export async function copyStepCommand(projectName: string, session: AgentSessionRef, item: ToolItem): Promise<void> {
  const parts = await wholeStep(projectName, session, item.id).catch(() => null);
  if (!parts) {
    toast.error("Couldn't read the command", { description: "Try again in a moment." });
    return;
  }
  const command = parts.find((part) => part.label === "Command")?.text;
  await copyToClipboard(command || item.subject || "");
}
