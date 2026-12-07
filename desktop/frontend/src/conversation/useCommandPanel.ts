import { useEffect, type Dispatch, type SetStateAction } from "react";
import { useTerminalCommands } from "../store/terminalCommands";
import { screenRows } from "./agentScreen";
import { isCommand, type PendingPrompt } from "./pending";
import { showsInput } from "./rewindScreen";

const LOOK_MS = 700;
// Looks in a row that find no input box, so a screen caught as it's redrawn isn't a panel.
const SURE = 2;

// A command such as /rewind opens a panel in Claude's terminal, and one that's
// closed again may never reach the conversation. While one is on its way, the
// terminal tells: no input box means its panel is up, and the box coming back
// that it's over, as does the shell when the command was to quit.
export function useCommandPanel(
  terminalId: string,
  pending: PendingPrompt[],
  setPending: Dispatch<SetStateAction<PendingPrompt[]>>,
  reading: boolean,
): void {
  const waiting = reading && pending.some((prompt) => isCommand(prompt) && !prompt.queued && !prompt.failed);
  useEffect(() => {
    if (!waiting) return;
    let gone = 0;
    const drop = (over: (prompt: PendingPrompt) => boolean) =>
      setPending((was) => (was.some(over) ? was.filter((prompt) => !over(prompt)) : was));
    const look = () => {
      if (useTerminalCommands.getState().atPrompt[terminalId]) return drop(isCommand);
      const rows = screenRows(terminalId);
      if (!rows.some((row) => row.trim())) return;
      if (showsInput(rows)) {
        gone = 0;
        return drop((prompt) => prompt.panel === true);
      }
      if (++gone < SURE) return;
      const opened = (prompt: PendingPrompt) => isCommand(prompt) && !prompt.queued && !prompt.failed && !prompt.panel;
      setPending((was) =>
        was.some(opened) ? was.map((prompt) => (opened(prompt) ? { ...prompt, panel: true } : prompt)) : was,
      );
    };
    const timer = setInterval(look, LOOK_MS);
    return () => clearInterval(timer);
  }, [waiting, terminalId, setPending]);
}
