import { useEffect, useState } from "react";
import { interactivePaneOutputAt, interactiveSessions } from "./components/InteractivePane";
import { answerKeys, sameDialog, toggles, type AgentDialog, type AgentDialogOption } from "./agentDialog";
import { putDraftAway, puttingAway } from "./agentDialogDraft";
import { lackingRows } from "./agentDialogFold";
import { currentTab, formWrites, type FormAction } from "./agentDialogForm";
import { isMoving, movesLand, noteMove } from "./agentDialogMoves";
import { readSandboxAsk } from "./agentDialogSandbox";
import { stillAnswers } from "./agentDialogTicks";
import { inTurn } from "./agentDialogTurns";
import { emptyOwnAnswer, sendWrites, writeAnswer, type AskedIn } from "./agentDialogWrite";
import { screenCols, screenRows, until } from "./conversation/agentScreen";
import { movingOn, noteAnswered } from "./conversation/answeredAsk";
import { mcpFormWrites, sameMcpForm, type McpFormAction } from "./agentDialogMcpForm";
import { keepMcpText, withMcpText } from "./agentDialogMcpText";
import { screenDialog } from "./components/terminal/screenDialog";
import { unfoldDialog } from "./components/terminal/unfoldDialog";
import { sendTerminalInput } from "./terminal-io";

const POLL_MS = 400;
// Claude soon draws a cut-off dialog again in a terminal that grew for it: read then, and
// show the cut-off one only if the whole one hasn't come by HOLD_MS.
const REDRAW_MS = 150;
const HOLD_MS = 900;
// An MCP form works out what a key does from what it drew for the key before.
const MCP_FORM_GAP_MS = 200;
// For another of a form's questions to come up.
const DRAWN_MS = 800;

/** Whether two reads draw the same: the same dialog, with the same option
 *  highlighted, the same preview beside it, the same note and place in line. */
export function sameScreen(a: AgentDialog | null, b: AgentDialog | null): boolean {
  if (!a || !b || !sameDialog(a, b)) return sameDialog(a, b);
  return (
    a.submit?.selected === b.submit?.selected &&
    a.folded === b.folded &&
    a.unlisted === b.unlisted &&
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

const askedIn = (terminalId: string): AskedIn => ({
  read: () => readAgentDialog(terminalId),
  rows: () => screenRows(terminalId),
  type: (data) => sendTerminalInput(terminalId, data),
  drewAt: () => interactivePaneOutputAt(terminalId),
});

const takesAnswers = (terminalId: string) =>
  putDraftAway(
    terminalId,
    () => screenRows(terminalId),
    () => readAgentDialog(terminalId) !== null,
    (key) => sendTerminalInput(terminalId, key),
  );

/** Whether two dialogs are questions of the same form. */
export const sameForm = (a: AgentDialog, b: AgentDialog) =>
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
export function answerAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  option: AgentDialogOption,
): Promise<"sent" | "changed"> {
  return inTurn(terminalId, async () => {
    if (!(await takesAnswers(terminalId)) || !(await settledAgentDialog(terminalId, shown))) return "changed";
    const now = readCardDialog(terminalId);
    if (!now || !stillAnswers(now, shown, option)) return "changed";
    if (movingOn(terminalId, now)) return "sent";
    const ready = await emptyOwnAnswer(askedIn(terminalId), now, option);
    if (!ready) return "changed";
    noteAnswered(terminalId, ready, !toggles(option));
    await sendTerminalInput(terminalId, answerKeys(ready, option));
    return "sent";
  });
}

/** Does `action` (a form's tab, a move, a note, cancel) with the keys the
 *  terminal takes for it — unless the screen no longer shows the dialog it was
 *  asked from. */
export function actOnAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  action: FormAction,
): Promise<"sent" | "changed"> {
  return inTurn(terminalId, async () => {
    if (!(await takesAnswers(terminalId))) return "changed";
    const now = readAgentDialog(terminalId);
    if (!now || !stillAnswers(now, shown)) return "changed";
    if (action.kind === "move") noteMove(terminalId, now, action.by);
    else if (action.kind === "step" || action.kind === "tab") noteMove(terminalId, now, 0, true);
    await sendWrites(askedIn(terminalId), formWrites(now, action));
    return "sent";
  });
}

/** Fills in an MCP server's form, or sends it, with the keys the terminal takes
 *  for `action` — unless the screen no longer shows the form it was asked from. */
export function actOnMcpForm(
  terminalId: string,
  shown: AgentDialog,
  action: McpFormAction,
): Promise<"sent" | "changed"> {
  return inTurn(terminalId, async () => {
    if (!(await takesAnswers(terminalId))) return "changed";
    const now = readAgentDialog(terminalId);
    if (!now?.mcpForm || !sameMcpForm(now.mcpForm, shown.mcpForm)) return "changed";
    if (action.kind === "accept" || action.kind === "decline") noteAnswered(terminalId, now);
    const writes = mcpFormWrites(now.mcpForm, action);
    await sendWrites(askedIn(terminalId), writes, MCP_FORM_GAP_MS);
    if (action.kind === "text" && writes.length) keepMcpText(terminalId, now.mcpForm, action.text);
    return "sent";
  });
}

/** Answers with `text` in `option`'s text box (writeAnswer), Shift+Tab sending
 *  it as `approve` asks — unless the screen no longer shows the dialog. */
export function writeAgentDialog(
  terminalId: string,
  shown: AgentDialog,
  option: AgentDialogOption,
  text: string,
  approve = false,
): Promise<"sent" | "changed"> {
  return inTurn(terminalId, async () => {
    if (!(await takesAnswers(terminalId)) || !(await settledAgentDialog(terminalId, shown))) return "changed";
    const now = readAgentDialog(terminalId);
    if (!now || !stillAnswers(now, shown, option)) return "changed";
    if (movingOn(terminalId, now)) return "sent";
    noteAnswered(terminalId, now, false);
    return writeAnswer(askedIn(terminalId), now, option, text, approve, () => noteAnswered(terminalId, now));
  });
}

/** Goes back to `asked`, another question of the form on screen, to answer it.
 *  Whether it's the one on screen now. */
export async function showAgentDialog(terminalId: string, asked: AgentDialog): Promise<boolean> {
  const onScreen = () => {
    const now = readAgentDialog(terminalId);
    return !!now && stillAnswers(now, asked);
  };
  const now = readAgentDialog(terminalId);
  if (onScreen() || !now || !sameForm(now, asked)) return onScreen();
  if ((await actOnAgentDialog(terminalId, now, { kind: "tab", to: currentTab(asked.tabs) })) === "changed") return false;
  return !!(await until(onScreen, DRAWN_MS));
}

const isCut = (dialog: AgentDialog) => !!dialog.folded || !!dialog.unlisted;

/** The dialog on a terminal's screen, or a question beside its message box,
 *  kept current while it is open: what a card answers. `seen`, what another card
 *  shows of it already, is drawn in place of a cut-off one until that's read. */
export function useAgentDialog(terminalId: string | null, seen: AgentDialog | null = null): AgentDialog | null {
  const [dialog, setDialog] = useState<AgentDialog | null>(() => {
    const first = terminalId ? readCardDialog(terminalId) : null;
    return first && isCut(first) ? seen : first;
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
      const lacks = next && !isCut(next) ? 0 : lackingRows(screenRows(terminalId));
      if (!lacks) return show(next);
      const mine = reads;
      void unfoldDialog(terminalId, lacks).then((grew) => {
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
