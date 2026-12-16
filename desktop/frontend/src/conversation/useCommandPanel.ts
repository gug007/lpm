import { useEffect, type Dispatch, type SetStateAction } from "react";
import { useTerminalCommands } from "../store/terminalCommands";
import { screenRows } from "./agentScreen";
import { codexInput } from "./codexScreen";
import { isCommand, type PendingPrompt } from "./pending";
import { showsInput } from "./rewindScreen";

const LOOK_MS = 700;
// Looks in a row that find no input box, so a screen caught as it's redrawn isn't a panel.
const SURE = 2;
// How long a command may take to be typed into Codex's input box and leave it.
const TYPED_MS = 3000;

const onItsWay = (prompt: PendingPrompt) => isCommand(prompt) && !prompt.queued && !prompt.failed;

/** The agents whose screen tells whether a command's panel is up. */
export type PanelAgent = "claude" | "codex";

export const panelAgent = (provider: string): PanelAgent | null =>
  provider === "claude" || provider === "codex" ? provider : null;

// A command such as /rewind opens a panel in the agent's terminal, and one that's
// closed again may never reach the conversation. While one is on its way, the
// terminal tells: no input box means its panel is up, and the box coming back
// that it's over, as does the shell when the command was to quit. Codex writes
// no command down, so one its input box no longer holds is over too.
export function useCommandPanel(
  terminalId: string,
  pending: PendingPrompt[],
  setPending: Dispatch<SetStateAction<PendingPrompt[]>>,
  agent: PanelAgent | null,
): void {
  const waiting = agent !== null && pending.some(onItsWay);
  useEffect(() => {
    if (!waiting) return;
    let gone = 0;
    const drop = (over: (prompt: PendingPrompt) => boolean) =>
      setPending((was) => (was.some(over) ? was.filter((prompt) => !over(prompt)) : was));
    const look = () => {
      if (useTerminalCommands.getState().atPrompt[terminalId]) return drop(isCommand);
      const rows = screenRows(terminalId);
      if (!rows.some((row) => row.trim())) return;
      const typed = agent === "codex" ? codexInput(rows) : null;
      if (typed !== null || (agent === "claude" && showsInput(rows))) {
        gone = 0;
        const ran = (prompt: PendingPrompt) =>
          typed !== null && !typed.startsWith("/") && onItsWay(prompt) && Date.now() - prompt.at >= TYPED_MS;
        return drop((prompt) => prompt.panel === true || ran(prompt));
      }
      if (++gone < SURE) return;
      const opened = (prompt: PendingPrompt) => onItsWay(prompt) && !prompt.panel;
      setPending((was) =>
        was.some(opened) ? was.map((prompt) => (opened(prompt) ? { ...prompt, panel: true } : prompt)) : was,
      );
    };
    const timer = setInterval(look, LOOK_MS);
    return () => clearInterval(timer);
  }, [waiting, agent, terminalId, setPending]);
}
