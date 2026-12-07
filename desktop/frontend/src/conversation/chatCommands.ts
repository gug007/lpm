// Claude Code commands the chat answers itself rather than have the agent open
// a panel in the terminal under it: /rewind picks a prompt in the chat, and
// /status is read off the terminal and shown in the chat.

export type ChatCommand = "rewind" | "status";

/** Done: the composer lets the command go as if sent. Kept: it stays there, to
 *  send again later. */
export type ChatCommandResult = "done" | "kept";

type Run = (command: ChatCommand) => ChatCommandResult;

const COMMAND = /^\s*\/(rewind|status)\s*$/;
const runners = new Map<string, Run>();

export function chatCommandOf(text: string): ChatCommand | null {
  return (COMMAND.exec(text)?.[1] as ChatCommand | undefined) ?? null;
}

/** Has the chat on `terminalId` answer its commands while it's on screen. */
export function registerChatCommands(terminalId: string, run: Run): () => void {
  runners.set(terminalId, run);
  return () => {
    if (runners.get(terminalId) === run) runners.delete(terminalId);
  };
}

/** Null when nothing in the chat answers `text`, which then goes to the agent. */
export function runChatCommand(terminalId: string, text: string): ChatCommandResult | null {
  const command = chatCommandOf(text);
  const run = command && runners.get(terminalId);
  return run ? run(command) : null;
}
