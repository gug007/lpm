import { useEffect, useState } from "react";
import { interactivePaneOutputAt, interactiveSessions } from "./components/InteractivePane";
import { answerKeys, sameDialog, type AgentDialog, type AgentDialogOption } from "./agentDialog";
import { formWrites, type FormAction } from "./agentDialogForm";
import { inputWrites } from "./agentDialogInput";
import { readSandboxAsk } from "./agentDialogSandbox";
import { screenRows } from "./conversation/agentScreen";
import { noteAnswered } from "./conversation/answeredAsk";
import { mcpFormWrites, type McpFormAction } from "./agentDialogMcpForm";
import { keepMcpText, withMcpText } from "./agentDialogMcpText";
import { screenDialog } from "./components/terminal/screenDialog";
import { sendTerminalInput } from "./terminal-io";

const POLL_MS = 400;
// Between the writes of one form action, so the terminal reads each key apart.
const WRITE_GAP_MS = 60;
// An MCP form works out what a key does from what it drew for the key before.
const MCP_FORM_GAP_MS = 200;

/** Whether two reads draw the same: the same dialog, with the same option
 *  highlighted, the same preview beside it and the same note. */
export function sameScreen(a: AgentDialog | null, b: AgentDialog | null): boolean {
  if (!a || !b || !sameDialog(a, b)) return sameDialog(a, b);
  return (
    a.submit?.selected === b.submit?.selected &&
    a.options.every(
      (option, i) =>
        option.selected === b.options[i].selected &&
        option.chosen === b.options[i].chosen &&
        option.text === b.options[i].text,
    ) &&
    a.preview?.join("\n") === b.preview?.join("\n") &&
    a.note === b.note &&
    JSON.stringify(a.mcpForm) === JSON.stringify(b.mcpForm)
  );
}

/** The dialog on a terminal's screen right now, or null when it shows none or
 *  this window holds no session for it. */
export function readAgentDialog(terminalId: string): AgentDialog | null {
  const term = interactiveSessions.get(terminalId)?.term;
  const dialog = term ? screenDialog(term) : null;
  return dialog?.mcpForm ? { ...dialog, mcpForm: withMcpText(terminalId, dialog.mcpForm) } : dialog;
}

/** What a card answers: the dialog on screen, else a question asked beside the
 *  message box, which still takes messages (agentDialogSandbox). */
const readCardDialog = (terminalId: string): AgentDialog | null =>
  readAgentDialog(terminalId) ?? readSandboxAsk(screenRows(terminalId));

/** Picks `option` with the keys the terminal takes for it — unless the screen no
 *  longer shows the dialog it was picked from. The keys are worked out from the
 *  screen as it is now, where the highlight may have moved. */
export async function answerAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  option: AgentDialogOption,
): Promise<"sent" | "changed"> {
  const now = readCardDialog(terminalId);
  if (!now || !sameDialog(now, shown)) return "changed";
  noteAnswered(terminalId, now);
  await sendTerminalInput(terminalId, answerKeys(now, option));
  return "sent";
}

/** Does `action` (a form's tab, a move, a note, cancel) with the keys the
 *  terminal takes for it — unless the screen no longer shows the dialog it was
 *  asked from. */
export async function actOnAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  action: FormAction,
): Promise<"sent" | "changed"> {
  const now = readAgentDialog(terminalId);
  if (!now || !sameDialog(now, shown)) return "changed";
  await sendWrites(terminalId, formWrites(now, action));
  return "sent";
}

/** Fills in an MCP server's form, or sends it, with the keys the terminal takes
 *  for `action` — unless the screen no longer shows the form it was asked from. */
export async function actOnMcpForm(
  terminalId: string,
  shown: AgentDialog,
  action: McpFormAction,
): Promise<"sent" | "changed"> {
  const now = readAgentDialog(terminalId);
  if (!now?.mcpForm || !sameDialog(now, shown)) return "changed";
  if (action.kind === "accept" || action.kind === "decline") noteAnswered(terminalId, now);
  const writes = mcpFormWrites(now.mcpForm, action);
  await sendWrites(terminalId, writes, MCP_FORM_GAP_MS);
  if (action.kind === "text" && writes.length) keepMcpText(terminalId, now.mcpForm, action.text);
  return "sent";
}

/** Answers with `text` in `option`'s text box (inputWrites), Shift+Tab sending
 *  it as `approve` asks — unless the screen no longer shows the dialog. */
export async function writeAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  option: AgentDialogOption,
  text: string,
  approve = false,
): Promise<"sent" | "changed"> {
  const now = readAgentDialog(terminalId);
  if (!now || !sameDialog(now, shown)) return "changed";
  noteAnswered(terminalId, now);
  await sendWrites(terminalId, inputWrites(now, option, text, approve));
  return "sent";
}

async function sendWrites(terminalId: string, writes: string[], gap = WRITE_GAP_MS): Promise<void> {
  for (const [i, data] of writes.entries()) {
    if (i) await new Promise((resolve) => setTimeout(resolve, gap));
    await sendTerminalInput(terminalId, data);
  }
}

/** The dialog on a terminal's screen, or a question beside its message box,
 *  kept current while it is open: what a card answers. */
export function useAgentDialog(terminalId: string | null): AgentDialog | null {
  const [dialog, setDialog] = useState<AgentDialog | null>(() =>
    terminalId ? readCardDialog(terminalId) : null,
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
      const next = readCardDialog(terminalId);
      setDialog((prev) => (sameScreen(prev, next) ? prev : next));
    };
    read();
    const timer = setInterval(read, POLL_MS);
    return () => clearInterval(timer);
  }, [terminalId]);

  return dialog;
}
