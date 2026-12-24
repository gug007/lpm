import { readAgentDialog } from "../agentDialogScreen";
import { providerMeta } from "../agentStatus";
import { toast } from "../notifications/toast";
import { sendTerminalInput } from "../terminal-io";
import { screenRows } from "./agentScreen";
import { setAgentTabView } from "./agentTabView";
import { codexInput } from "./codexScreen";
import { showsInput } from "./rewindScreen";
import { panelAgent, type PanelAgent } from "./useCommandPanel";

const ESC = "\x1b";
const LEAVES = /\besc (?:to )?(close|cancel|exit|(?:go )?back)\b/i;
// The top of a panel, whose hint is out of sight in one taller than the screen.
const EDGE = /^\s*▔{20,}\s*$/;
const HINT_ROWS = 2;
const TOAST_MS = 10_000;

/** What Esc does to the panel a command opened in the agent's terminal, in place
 *  of its input box: null without one. */
export function panelEsc(rows: string[], agent: PanelAgent): string | null {
  if (agent === "codex" ? codexInput(rows) !== null : showsInput(rows)) return null;
  const hint = rows.filter((row) => row.trim()).slice(-HINT_ROWS);
  const leaves = LEAVES.exec(hint.join(" "))?.[1].toLowerCase();
  return leaves ?? (rows.some((row) => EDGE.test(row)) ? "close" : null);
}

/** What Esc does to the panel open in the agent's terminal, which would take a
 *  prompt as keys: null without one. A question on screen isn't one: it has its
 *  own answer (deliverInput). */
export function openPanelEsc(terminalId: string, provider: string): string | null {
  const agent = panelAgent(provider);
  const esc = agent && panelEsc(screenRows(terminalId), agent);
  return esc && !readAgentDialog(terminalId) ? esc : null;
}

// Keeps a prompt sent from the chat out of a panel open in the agent's terminal.
// True when it was held back. Only what Esc merely closes is closed from here.
export function heldFromPanel(terminalId: string, provider: string): boolean {
  const esc = openPanelEsc(terminalId, provider);
  if (!esc) return false;
  const close = () => {
    if (openPanelEsc(terminalId, provider) === "close") void sendTerminalInput(terminalId, ESC).catch(() => {});
  };
  toast.error(`${providerMeta(provider).short} has something open in the terminal`, {
    description: "Nothing was sent. Close it, then send again.",
    duration: TOAST_MS,
    action:
      esc === "close"
        ? { label: "Close it", onClick: close }
        : { label: "Show terminal", onClick: () => setAgentTabView("terminal") },
  });
  return true;
}
