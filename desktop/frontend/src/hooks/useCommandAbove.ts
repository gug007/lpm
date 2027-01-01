import type { Terminal } from "@xterm/xterm";
import { useEffect, useState } from "react";
import { commandAbove, type CommandAbove } from "../components/terminal/commandOutput";
import { useTerminalCommands } from "../store/terminalCommands";

const sameCommand = (a: CommandAbove | null, b: CommandAbove | null) =>
  a === b || (!!a && !!b && a.command === b.command && a.code === b.code && a.ms === b.ms);

/** The command whose output tops a terminal scrolled up, its own line being out
 *  of view. Looked up only while `on`, so a terminal at its bottom costs nothing. */
export function useCommandAbove(term: Terminal | undefined, terminalId: string, on: boolean): CommandAbove | null {
  const [above, setAbove] = useState<CommandAbove | null>(null);
  const endedAt = useTerminalCommands((s) => s.byId[terminalId]?.last?.at);

  useEffect(() => {
    if (!term || !on) {
      setAbove(null);
      return;
    }
    const read = () => {
      const next = commandAbove(term);
      setAbove((shown) => (sameCommand(shown, next) ? shown : next));
    };
    read();
    const follows = [term.onScroll(read), term.onWriteParsed(read), term.onResize(read)];
    return () => follows.forEach((f) => f.dispose());
  }, [term, on, endedAt]);

  return above;
}
