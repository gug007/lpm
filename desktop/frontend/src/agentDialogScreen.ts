import { useEffect, useState } from "react";
import { interactivePaneOutputAt, interactiveSessions } from "./components/InteractivePane";
import { answerKeys, sameDialog, type AgentDialog, type AgentDialogOption } from "./agentDialog";
import { screenDialog } from "./components/terminal/screenDialog";
import { sendTerminalInput } from "./terminal-io";

const POLL_MS = 400;

/** The dialog on a terminal's screen right now, or null when it shows none or
 *  this window holds no session for it. */
export function readAgentDialog(terminalId: string): AgentDialog | null {
  const term = interactiveSessions.get(terminalId)?.term;
  return term ? screenDialog(term) : null;
}

/** Picks `option` with the keys the terminal takes for it — unless the screen no
 *  longer shows the dialog it was picked from. The keys are worked out from the
 *  screen as it is now, where the highlight may have moved. */
export async function answerAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  option: AgentDialogOption,
): Promise<"sent" | "changed"> {
  const now = readAgentDialog(terminalId);
  if (!now || !sameDialog(now, shown)) return "changed";
  await sendTerminalInput(terminalId, answerKeys(now, option));
  return "sent";
}

/** The dialog on a terminal's screen, kept current while it is open. */
export function useAgentDialog(terminalId: string | null): AgentDialog | null {
  const [dialog, setDialog] = useState<AgentDialog | null>(() =>
    terminalId ? readAgentDialog(terminalId) : null,
  );

  useEffect(() => {
    if (!terminalId) {
      setDialog(null);
      return;
    }
    let seenOutputAt = -1;
    const read = () => {
      const outputAt = interactivePaneOutputAt(terminalId);
      if (outputAt === seenOutputAt) return;
      seenOutputAt = outputAt;
      const next = readAgentDialog(terminalId);
      setDialog((prev) => (sameDialog(prev, next) ? prev : next));
    };
    read();
    const timer = setInterval(read, POLL_MS);
    return () => clearInterval(timer);
  }, [terminalId]);

  return dialog;
}
