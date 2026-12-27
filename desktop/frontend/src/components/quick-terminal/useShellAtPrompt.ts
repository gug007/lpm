import { useEffect, useState } from "react";
import { TerminalForegroundCommand } from "../../../bridge/commands";
import { isShellAtPrompt } from "../../shellCommand";
import { useTerminalCommands } from "../../store/terminalCommands";

export async function shellIsAtPrompt(terminalId: string): Promise<boolean> {
  const told = useTerminalCommands.getState().atPrompt[terminalId];
  if (told !== undefined) return told;
  return isShellAtPrompt(await TerminalForegroundCommand(terminalId).catch(() => ""));
}

// Whether the shell waits at its prompt. One that doesn't say is asked about each
// time the window drops down.
export function useShellAtPrompt(terminalId: string | null, shown: boolean): boolean {
  const told = useTerminalCommands((s) => (terminalId ? s.atPrompt[terminalId] : undefined));
  const [asked, setAsked] = useState<string | null>(null);

  useEffect(() => {
    setAsked(null);
    if (!terminalId || !shown || told !== undefined) return;
    let gone = false;
    void shellIsAtPrompt(terminalId).then((atPrompt) => {
      if (!gone && atPrompt) setAsked(terminalId);
    });
    return () => {
      gone = true;
    };
  }, [terminalId, shown, told]);

  return told ?? (terminalId !== null && asked === terminalId);
}
