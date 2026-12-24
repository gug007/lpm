import { agentRelaunchCmd } from "./agentRelaunch";
import { toast } from "./notifications/toast";
import { useTerminalCommands } from "./store/terminalCommands";
import { sendTerminalInput } from "./terminal-io";

// The tab a prompt for its agent goes to, and what brings that agent back.
export interface AgentTarget {
  projectName: string;
  terminalId: string;
  /** As the composer names it: "Claude", "Codex"… */
  agent: string;
  /** The tab's resume command, else the one it opened with. */
  launchCmd: string | undefined;
  /** The one it opened with, which makes an unwritten fork again. */
  startCmd?: string;
}

// The tab's own shell is back at its prompt: its agent quit, crashed or never
// came up, so whatever is typed in now runs as a command. A shell that doesn't
// report its prompt says nothing here.
function shellHasTab(terminalId: string): boolean {
  return useTerminalCommands.getState().atPrompt[terminalId] === true;
}

// Keeps a prompt meant for the agent out of the shell, and offers to start the
// agent again. True when the prompt was held back.
export function heldFromShell(target: AgentTarget): boolean {
  if (!shellHasTab(target.terminalId)) return false;
  const { agent, launchCmd } = target;
  toast.error(`${agent} isn't running in this tab`, {
    description: "Nothing was sent. Start it, then send again.",
    action: launchCmd ? { label: `Start ${agent}`, onClick: () => void startAgent(target) } : undefined,
  });
  return true;
}

async function startAgent({ projectName, terminalId, launchCmd, startCmd }: AgentTarget) {
  const cmd = await agentRelaunchCmd(projectName, launchCmd, startCmd);
  if (cmd && shellHasTab(terminalId)) await sendTerminalInput(terminalId, `${cmd}\n`).catch(() => {});
}
