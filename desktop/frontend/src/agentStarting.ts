import { create } from "zustand";
import { agentProviderOfCommand, parseAgentCommand } from "./agentSession";
import { useTerminalCommands } from "./store/terminalCommands";

// An agent that never says it's up is taken to be after this long.
const CEILING_MS = 60_000;

interface Start {
  claude: boolean;
  typed: boolean;
  /** The shell said it runs the command. */
  ran: boolean;
  settle: (up: boolean) => void;
  settled: Promise<boolean>;
}

const starts = new Map<string, Start>();
const useStarting = create<Record<string, true>>(() => ({}));

const hasChat = (cmd: string) =>
  agentProviderOfCommand(cmd) !== null || parseAgentCommand(cmd)?.program === "opencode";

// `cmd` is about to be typed into a tab's shell. Until the agent it starts reads
// the terminal, whatever is typed is lost, so a prompt waits for it.
export function noteAgentStarting(terminalId: string, cmd: string): void {
  if (!hasChat(cmd)) return;
  starts.get(terminalId)?.settle(false);
  let resolve: (up: boolean) => void;
  const settled = new Promise<boolean>((r) => (resolve = r));
  const unsubscribe = useTerminalCommands.subscribe(({ atPrompt }) => {
    if (!start.typed) return;
    if (atPrompt[terminalId] === false) start.ran = true;
    // Back at the shell's prompt: it couldn't start.
    else if (start.ran && atPrompt[terminalId]) start.settle(false);
  });
  const ceiling = setTimeout(() => start.settle(true), CEILING_MS);
  const start: Start = {
    claude: agentProviderOfCommand(cmd) === "claude",
    typed: false,
    ran: false,
    settled,
    settle: (up) => {
      if (starts.get(terminalId) !== start) return;
      starts.delete(terminalId);
      unsubscribe();
      clearTimeout(ceiling);
      useStarting.setState(({ [terminalId]: _, ...rest }) => rest, true);
      resolve(up);
    },
  };
  starts.set(terminalId, start);
  useStarting.setState({ [terminalId]: true });
}

export function noteAgentTyped(terminalId: string): void {
  const start = starts.get(terminalId);
  if (start) start.typed = true;
}

// The program in the terminal asked for pastes to be marked: the shell at each
// prompt, and an agent once it reads what's typed.
export function notePastesMarked(terminalId: string): void {
  const start = starts.get(terminalId);
  if (start?.typed && !useTerminalCommands.getState().atPrompt[terminalId]) start.settle(true);
}

export const agentStarting = (terminalId: string): boolean => starts.has(terminalId);
export const claudeStarting = (terminalId: string): boolean => starts.get(terminalId)?.claude ?? false;

/** Resolves false when the agent couldn't start and the shell has the tab again. */
export const agentStarted = (terminalId: string): Promise<boolean> =>
  starts.get(terminalId)?.settled ?? Promise.resolve(true);

export const useAgentStarting = (terminalId: string): boolean => useStarting((s) => s[terminalId] ?? false);
