import { AgentAskRead } from "../bridge/commands";
import type { AgentDialog } from "./agentDialog";
import { dialogAbout } from "./agentDialogAbout";
import { readCardDialog } from "./agentDialogScreen";
import { interactivePaneOutputAt } from "./components/InteractivePane";
import { onSecondsTick } from "./hooks/useSecondsClock";
import { isPeerName } from "./peer/markers";
import { shownAsk } from "./peerAgentAsk";

// A wait can be reported before the agent has drawn its question.
const DRAWN_LATE_MS = 800;
const DRAWN_LATE_TRIES = 2;

/** What a dialog asks, in the order the sidebar's card has it: the question,
 *  then the command or change it is about. */
export function askText(dialog: AgentDialog | null): string | undefined {
  if (!dialog || dialog.mcpForm) return undefined;
  return [dialog.question, ...dialogAbout(dialog).what].filter(Boolean).join("\n") || undefined;
}

// A form moves on to its next question within the same wait, so its screen is
// looked at again, but read only when something was drawn on it.
function followHere(terminalId: string, say: (question: string) => void): () => void {
  let drawnAt = -1;
  const look = () => {
    const at = interactivePaneOutputAt(terminalId);
    if (at === drawnAt) return;
    drawnAt = at;
    const question = askText(readCardDialog(terminalId));
    if (question) say(question);
  };
  look();
  return onSecondsTick(look);
}

function followOnPeer(project: string, terminalId: string, say: (question: string) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const look = async (tries: number) => {
    const ask = await AgentAskRead(project, terminalId).catch(() => null);
    if (stopped) return;
    const question = askText(shownAsk(ask));
    if (question) say(question);
    else if (ask?.key && tries > 0) timer = setTimeout(() => void look(tries - 1), DRAWN_LATE_MS);
  };
  void look(DRAWN_LATE_TRIES);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

/** Tells `say` what the agent in a tab asks, read off its screen, until the
 *  returned function is called. A question that can't be read says nothing. */
export function followAsk(project: string, terminalId: string, say: (question: string) => void): () => void {
  return isPeerName(project) ? followOnPeer(project, terminalId, say) : followHere(terminalId, say);
}
