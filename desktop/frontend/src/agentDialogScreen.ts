import { useEffect, useState } from "react";
import { interactivePaneOutputAt, interactiveSessions } from "./components/InteractivePane";
import { answerKeys, sameDialog, toggles, type AgentDialog, type AgentDialogOption } from "./agentDialog";
import { putDraftAway, puttingAway } from "./agentDialogDraft";
import { cutFold } from "./agentDialogFold";
import { formWrites, type FormAction } from "./agentDialogForm";
import { inputWrites } from "./agentDialogInput";
import { isMoving, movesLand, noteMove } from "./agentDialogMoves";
import { readSandboxAsk } from "./agentDialogSandbox";
import { stillAnswers } from "./agentDialogTicks";
import { screenCols, screenRows } from "./conversation/agentScreen";
import { movingOn, noteAnswered } from "./conversation/answeredAsk";
import { mcpFormWrites, type McpFormAction } from "./agentDialogMcpForm";
import { keepMcpText, withMcpText } from "./agentDialogMcpText";
import { screenDialog } from "./components/terminal/screenDialog";
import { unfoldDialog } from "./components/terminal/unfoldDialog";
import { sendTerminalInput } from "./terminal-io";

const POLL_MS = 400;
// Claude soon draws a cut-off dialog again in a terminal that grew for it: read then, and
// show the cut-off one only if the whole one hasn't come by HOLD_MS.
const REDRAW_MS = 150;
const HOLD_MS = 900;
// Between the writes of one form action, so the terminal reads each key apart.
const WRITE_GAP_MS = 60;
// An MCP form works out what a key does from what it drew for the key before.
const MCP_FORM_GAP_MS = 200;

/** Whether two reads draw the same: the same dialog, with the same option
 *  highlighted, the same preview beside it, the same note and place in line. */
export function sameScreen(a: AgentDialog | null, b: AgentDialog | null): boolean {
  if (!a || !b || !sameDialog(a, b)) return sameDialog(a, b);
  return (
    a.submit?.selected === b.submit?.selected &&
    a.folded === b.folded &&
    a.place === b.place &&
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
export const readCardDialog = (terminalId: string): AgentDialog | null =>
  readAgentDialog(terminalId) ?? readSandboxAsk(screenRows(terminalId), screenCols(terminalId));

const takesAnswers = (terminalId: string) =>
  putDraftAway(
    terminalId,
    () => screenRows(terminalId),
    () => readAgentDialog(terminalId) !== null,
    (key) => sendTerminalInput(terminalId, key),
  );

const sameForm = (a: AgentDialog, b: AgentDialog) =>
  !!a.tabs && a.tabs.map((tab) => tab.label).join("\0") === b.tabs?.map((tab) => tab.label).join("\0");

/** What a card answers once the screen shows the highlight where the keys pressed
 *  before put it, in another of a form's questions too: `shown` when none did, and
 *  null if it never does. */
export async function settledAgentDialog(terminalId: string, shown: AgentDialog): Promise<AgentDialog | null> {
  if (!isMoving(terminalId)) return shown;
  if (!(await movesLand(terminalId, () => readCardDialog(terminalId)))) return null;
  const now = readCardDialog(terminalId);
  return now && (stillAnswers(now, shown) || sameForm(now, shown)) ? now : null;
}

/** Picks `option` with the keys the terminal takes for it — unless the screen no
 *  longer shows the dialog it was picked from. The keys are worked out from the
 *  screen as it is now, where the highlight may have moved. */
export async function answerAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  option: AgentDialogOption,
): Promise<"sent" | "changed"> {
  if (!(await takesAnswers(terminalId)) || !(await settledAgentDialog(terminalId, shown))) return "changed";
  const now = readCardDialog(terminalId);
  if (!now || !stillAnswers(now, shown, option)) return "changed";
  if (movingOn(terminalId, now)) return "sent";
  noteAnswered(terminalId, now, !toggles(option));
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
  if (!(await takesAnswers(terminalId))) return "changed";
  const now = readAgentDialog(terminalId);
  if (!now || !stillAnswers(now, shown)) return "changed";
  if (action.kind === "move") noteMove(terminalId, now, action.by);
  else if (action.kind === "step" || action.kind === "tab") noteMove(terminalId, now, 0, true);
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
  if (!(await takesAnswers(terminalId))) return "changed";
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
  if (!(await takesAnswers(terminalId)) || !(await settledAgentDialog(terminalId, shown))) return "changed";
  const now = readAgentDialog(terminalId);
  if (!now || !stillAnswers(now, shown, option)) return "changed";
  noteAnswered(terminalId, now, option.checked === undefined);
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
 *  kept current while it is open: what a card answers. `seen`, what another card
 *  shows of it already, is drawn in place of a cut-off one until that's read. */
export function useAgentDialog(terminalId: string | null, seen: AgentDialog | null = null): AgentDialog | null {
  const [dialog, setDialog] = useState<AgentDialog | null>(() => {
    const first = terminalId ? readCardDialog(terminalId) : null;
    return first?.folded ? seen : first;
  });

  useEffect(() => {
    if (!terminalId) {
      setDialog(null);
      return;
    }
    let seenOutputAt = -1;
    let reads = 0;
    let held: ReturnType<typeof setTimeout>[] = [];
    const drop = () => {
      reads += 1;
      held.forEach(clearTimeout);
      held = [];
    };
    const show = (next: AgentDialog | null) => setDialog((prev) => (sameScreen(prev, next) ? prev : next));
    const read = () => {
      const outputAt = interactivePaneOutputAt(terminalId);
      if (outputAt === seenOutputAt || puttingAway(terminalId)) return;
      seenOutputAt = outputAt;
      drop();
      const next = readCardDialog(terminalId);
      const folded = next ? next.folded : cutFold(screenRows(terminalId)).folded;
      if (!folded) return show(next);
      const mine = reads;
      void unfoldDialog(terminalId, folded).then((grew) => {
        if (mine !== reads) return;
        if (!grew) return show(next);
        held = [setTimeout(read, REDRAW_MS), setTimeout(() => show(next), HOLD_MS)];
      });
    };
    read();
    const timer = setInterval(read, POLL_MS);
    return () => {
      clearInterval(timer);
      drop();
    };
  }, [terminalId]);

  return dialog;
}
