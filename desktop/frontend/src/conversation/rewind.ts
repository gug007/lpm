import { interactiveSessions } from "../components/InteractivePane";
import { bufferLines } from "../components/terminal/consoleActions";
import { plural } from "../projectArchive";
import { sendTerminalInput } from "../terminal-io";
import {
  RESTORE_BOTH,
  RESTORE_CHAT,
  agentInput,
  rewindList,
  rewindOption,
  rewindSelected,
  showsPrompt,
  showsRewind,
  showsRewindMenu,
} from "./rewindScreen";
import type { ConversationItem } from "./types";

const UP = "\x1b[A";
const ESC = "\x1b";
const CLEAR_INPUT = "\x03";
const POLL_MS = 60;
const SHOWS_MS = 4000;
const MOVES_MS = 1200;
const RESTORES_MS = 20_000;
// Past this many rows up, the prompt isn't in the list.
const MAX_ROWS = 400;

export interface RewindPlan {
  prompt: string;
  /** Later prompts that read the same, to pass on the way up the list. */
  skip: number;
  /** Files the agent changed since. */
  changed: number;
  /** It ran commands since: what they changed, a rewind leaves. */
  ran: boolean;
}

/** What the dialog says a rewind to before the prompt undoes, and what it leaves. */
export function rewindText({ changed, ran }: RewindPlan): string {
  if (changed > 0) {
    const restored = `${plural(changed, "file")} changed since then. Claude restores ${changed === 1 ? "it" : "them"} from its checkpoints, and forgets everything after the prompt.`;
    return ran ? `${restored} Anything its commands changed stays as it is.` : restored;
  }
  const left = ran
    ? "Files stay as they are, including anything its commands changed since then."
    : "No files changed since then.";
  return `Claude forgets everything after the prompt. ${left}`;
}

const firstLine = (text: string) => (text.split("\n").find((line) => line.trim()) ?? "").trim();

/** What rewinding to before prompt `id` goes back over. */
export function rewindPlan(items: ConversationItem[], id: string): RewindPlan | null {
  const at = items.findIndex((item) => item.id === id);
  const target = items[at];
  if (target?.kind !== "prompt" || !target.text.trim()) return null;
  const later = items.slice(at + 1);
  const skip = later.filter((item) => item.kind === "prompt" && firstLine(item.text) === firstLine(target.text)).length;
  const paths = later.flatMap((item) =>
    item.kind === "tool" && item.what === "edit" && item.state === "done" && item.path ? [item.path] : [],
  );
  const ran = later.some((item) => item.kind === "tool" && item.what === "run");
  return { prompt: target.text, skip, changed: new Set(paths).size, ran };
}

function screen(terminalId: string): string[] {
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return [];
  const top = term.buffer.active.baseY;
  return bufferLines(term, top, top + term.rows);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until<T>(read: () => T | null | undefined | false, within: number): Promise<T | null> {
  const end = Date.now() + within;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) return null;
    await sleep(POLL_MS);
  }
}

/** Goes back to before the plan's prompt with Claude Code's own /rewind, driven
 *  as a person would from the keyboard, reading each step off the screen so the
 *  agent's memory and its file checkpoints go back together. `code` restores
 *  the files too. Throws with what went wrong. The phone's twin is
 *  src-tauri/src/remote/rewind.rs. */
export async function rewindAgent(terminalId: string, plan: RewindPlan, code: boolean): Promise<void> {
  const rows = () => screen(terminalId);
  const send = (data: string) => sendTerminalInput(terminalId, data);
  const close = async () => {
    await send(ESC);
    if (!(await until(() => !showsRewind(rows()), 600))) await send(ESC);
  };
  const fail = async (why: string): Promise<never> => {
    await close();
    throw new Error(why);
  };

  await send("/rewind");
  await until(() => agentInput(rows())?.startsWith("/rewind"), 1000);
  await sleep(150);
  await send("\r");
  if (!(await until(() => rewindSelected(rows()), SHOWS_MS))) return fail("Claude didn't open its rewind list.");

  let skip = plan.skip;
  for (let n = 0; n < MAX_ROWS; n++) {
    const before = rewindList(rows())?.join("\n");
    await send(UP);
    // Two prompts that read the same are told apart by where the marker is.
    const now = await until(() => {
      const shown = rows();
      return rewindList(shown)?.join("\n") !== before ? rewindSelected(shown) : null;
    }, MOVES_MS);
    if (!now) return fail("That prompt isn't in Claude's rewind list.");
    if (!showsPrompt(now, plan.prompt)) continue;
    if (skip === 0) return restore(code, rows, send, fail);
    skip--;
  }
  return fail("That prompt isn't in Claude's rewind list.");
}

async function restore(
  code: boolean,
  rows: () => string[],
  send: (data: string) => Promise<unknown>,
  fail: (why: string) => Promise<never>,
): Promise<void> {
  await send("\r");
  const menu = await until(() => {
    const shown = rows();
    return showsRewindMenu(shown) ? shown : null;
  }, SHOWS_MS);
  if (!menu) return fail("Claude didn't ask what to restore.");
  const key = rewindOption(menu, code ? RESTORE_BOTH : RESTORE_CHAT);
  if (!key) return fail("Claude has no checkpoint to restore the code from. Rewind the chat only.");
  await send(key);
  if (!(await until(() => !showsRewind(rows()), RESTORES_MS))) {
    throw new Error("Claude is still restoring. Check the terminal.");
  }
  // Claude puts the prompt back in its input; it goes to lpm's composer instead,
  // so sending it from there doesn't send it twice.
  if (await until(() => agentInput(rows()), 1500)) await send(CLEAR_INPUT);
}
