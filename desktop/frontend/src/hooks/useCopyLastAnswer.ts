import { toast } from "../notifications/toast";
import { SetClipboardText } from "../../bridge/commands";
import type { AgentSessionRef } from "../agentSession";
import { fetchLastAnswer } from "../lastAnswer";
import { useConfirmFlash } from "./useConfirmFlash";

/** Copies the agent's last answer — read from its own session transcript, so
 *  the clipboard gets the original markdown (tables intact) rather than what a
 *  drag-selection over the rendered terminal would capture. `copied` flashes
 *  true briefly after a successful copy; `flashCopied` triggers the same flash
 *  for a copy made elsewhere (the recent-answers pick-list). */
export function useCopyLastAnswer(projectName: string, session: AgentSessionRef) {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = async () => {
    if (await copyLastAnswer(projectName, session)) flashCopied();
  };

  return { copied, copy, flashCopied };
}

export async function copyLastAnswer(projectName: string, session: AgentSessionRef | null): Promise<boolean> {
  const text = await fetchLastAnswer(projectName, session, "No answer to copy yet");
  if (text === null) return false;
  try {
    await SetClipboardText(text);
    return true;
  } catch (err) {
    toast.error(String(err));
    return false;
  }
}
