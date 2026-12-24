import { sendTerminalInput } from "../terminal-io";
import { heldInput, screenCols, screenRows, sleep, until } from "./agentScreen";
import { showsInput } from "./rewindScreen";
import { scrolledIn, showsDiagnostics, showsStatus, statusGroups, statusWindow, type StatusGroup, type StatusWindow } from "./statusScreen";
import { typeCommand } from "./typeCommand";

const ESC = "\x1b";
const PAGE_DOWN = "\x1b[6~";
const DOWN = "\x1b[B";
const BACKSPACE = "\x7f";
const COMMAND = "/status";
const SHOWS_MS = 4000;
// The panel is drawn a moment before it takes keys.
const TAKES_KEYS_MS = 150;
// What's wrong with Claude's setup is added a moment after the rest, and nothing
// is when all is well.
const DIAGNOSES_MS = 1000;
const SCROLLS_MS = 700;
const CLOSES_MS = 1000;
const MAX_PAGES = 40;

/** Claude Code's /status, opened in its terminal, read to the end and closed
 *  again. Esc there closes only the panel, so this works while Claude is busy
 *  too. Throws with what went wrong. The phone's twin is
 *  src-tauri/src/remote/agent_status.rs. */
export async function readStatus(terminalId: string): Promise<StatusGroup[]> {
  const rows = () => screenRows(terminalId);
  const send = (data: string) => sendTerminalInput(terminalId, data);
  if (!showsInput(rows())) throw new Error("Claude has something open in the terminal. Finish it there first.");
  // Typed after what's there, /status would go out as part of a prompt.
  if (heldInput(terminalId) !== null) throw new Error("Claude's input in the terminal holds text. Send or clear it first.");

  await typeCommand(terminalId, COMMAND);
  const first = await until(() => {
    const now = statusWindow(rows());
    return now && showsStatus(now) ? now : null;
  }, SHOWS_MS);
  try {
    if (!first) throw new Error("Claude didn't show its status.");
    await sleep(TAKES_KEYS_MS);
    await until(() => {
      const now = statusWindow(rows());
      return now && showsDiagnostics(now);
    }, DIAGNOSES_MS);
    let shown: StatusWindow = statusWindow(rows()) ?? first;
    const read = [...shown.body];
    for (let n = 0; n < MAX_PAGES && !shown.end; n++) {
      const next = (await scroll(PAGE_DOWN, shown.body)) ?? (await scroll(DOWN, shown.body));
      if (!next) break;
      read.push(...scrolledIn(shown.body, next.body));
      shown = next;
    }
    return statusGroups(read, screenCols(terminalId));
  } finally {
    await close();
  }

  async function scroll(key: string, from: string[]): Promise<StatusWindow | null> {
    const before = from.join("\n");
    await send(key);
    return until(() => {
      const now = statusWindow(rows());
      return now && now.body.join("\n") !== before ? now : null;
    }, SCROLLS_MS);
  }

  // A second Esc only while the panel is still up: with it gone, Esc would stop
  // Claude's turn. Never opened, the command is taken back out of the input.
  async function close() {
    if (!statusWindow(rows())) {
      if (heldInput(terminalId)?.startsWith(COMMAND)) await send(BACKSPACE.repeat(COMMAND.length));
      return;
    }
    await send(ESC);
    if (!(await until(() => !statusWindow(rows()), CLOSES_MS))) await send(ESC);
  }
}
