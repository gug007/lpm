import { readAgentDialog } from "../agentDialogScreen";
import { toast } from "../notifications/toast";
import { sendTerminalInput } from "../terminal-io";
import { screenRows } from "./agentScreen";
import { setAgentTabView } from "./agentTabView";
import { showsInput } from "./rewindScreen";

const ESC = "\x1b";
const LEAVES = /\besc to (close|cancel|exit|go back)\b/i;
// The top of a panel, whose hint is out of sight in one taller than the screen.
const EDGE = /^\s*▔{20,}\s*$/;
const HINT_ROWS = 2;
const TOAST_MS = 10_000;

/** What Esc does to the panel a command opened in Claude's terminal, in place
 *  of its input box: null without one. */
export function panelEsc(rows: string[]): string | null {
  if (showsInput(rows)) return null;
  const hint = rows.filter((row) => row.trim()).slice(-HINT_ROWS);
  const leaves = LEAVES.exec(hint.join(" "))?.[1].toLowerCase();
  return leaves ?? (rows.some((row) => EDGE.test(row)) ? "close" : null);
}

// Keeps a prompt sent from the chat out of a panel open in Claude's terminal,
// which would take it as keys. True when it was held back. A question on screen
// has its own answer (deliverInput), and only what Esc merely closes is closed
// from here.
export function heldFromPanel(terminalId: string): boolean {
  const esc = panelEsc(screenRows(terminalId));
  if (!esc || readAgentDialog(terminalId)) return false;
  const close = () => {
    if (panelEsc(screenRows(terminalId)) === "close") void sendTerminalInput(terminalId, ESC).catch(() => {});
  };
  toast.error("Claude has something open in the terminal", {
    description: "Nothing was sent. Close it, then send again.",
    duration: TOAST_MS,
    action:
      esc === "close"
        ? { label: "Close it", onClick: close }
        : { label: "Show terminal", onClick: () => setAgentTabView("terminal") },
  });
  return true;
}
