import { aboveDraft } from "../agentDialogDraft";
import { plural } from "../projectArchive";
import { sendTerminalInput } from "../terminal-io";
import { heldInput, screenRows, sleep, until } from "./agentScreen";
import { emptyInput } from "./emptyInput";
import { editedPaths } from "./rewindChoices";
import { typeCommand } from "./typeCommand";
import {
  RESTORE_BOTH,
  RESTORE_CHAT,
  quotesPrompt,
  rewindList,
  rewindOption,
  rewindQuote,
  rewindSelected,
  showsInput,
  showsPrompt,
  showsRewind,
  showsRewindMenu,
} from "./rewindScreen";
import type { ConversationItem } from "./types";

const COMMAND = "/rewind";
const UP = "\x1b[A";
const ESC = "\x1b";
const CLEAR_INPUT = "\x03";
const BACKSPACE = "\x7f";
const SHOWS_MS = 4000;
// The list is drawn a moment before it takes keys: one sent sooner goes to the
// input box under it.
const TAKES_KEYS_MS = 150;
// A busy computer draws a key this late. Sent again too soon, it moves twice.
const MOVES_MS = 4000;
const RESTORES_MS = 20_000;
// Past this many rows up, the prompt isn't in the list.
const MAX_ROWS = 400;

/** What lpm puts back when a chat is rewound. */
export interface RewindFiles {
  count: number;
  /** Every file goes back, what was changed outside the chat included, as the chat's changes won't come off alone. */
  whole: boolean;
  /** Another tab's agent has worked in the folder since. */
  others: boolean;
}

export interface RewindPlan {
  prompt: string;
  /** The prompts after it, passed on the way up the list. */
  later: string[];
  /** Files the agent changed since. */
  changed: number;
  /** It ran commands since: what they changed, a rewind leaves. */
  ran: boolean;
  /** The files the agent edited since. */
  paths: string[];
  /** lpm saved the files before the prompt's turn, so it puts them back rather than Claude. */
  checkpoint?: string;
  files?: RewindFiles;
}

/** Files a rewind to before the prompt puts back. */
export const rewindCount = ({ changed, files }: RewindPlan): number => files?.count ?? changed;

/** What the dialog says a rewind to before the prompt undoes, and what it leaves. */
export function rewindText({ changed, ran, files }: RewindPlan): string {
  if (files) {
    const { count, whole, others } = files;
    if (count === 0) return "Claude forgets everything after the prompt. The files are already back to how they were before it.";
    const them = count === 1 ? "it back as it was" : "them back as they were";
    const back = whole
      ? "every file back as it was before the prompt, changes made outside this chat included"
      : `${them} before the prompt, what commands changed included`;
    const text = `${plural(count, "file")} changed since then. lpm puts ${back}, and Claude forgets everything after it.`;
    return others ? `${text} Another agent has worked in this folder since. ${whole ? "Its changes go too." : "Its changes stay."}` : text;
  }
  if (changed > 0) {
    const restored = `${plural(changed, "file")} changed since then. Claude restores ${changed === 1 ? "it" : "them"} from its checkpoints, and forgets everything after the prompt.`;
    return ran ? `${restored} Anything its commands changed stays as it is.` : restored;
  }
  const left = ran
    ? "Files stay as they are, including anything its commands changed since then."
    : "No files changed since then.";
  return `Claude forgets everything after the prompt. ${left}`;
}

/** What rewinding to before prompt `id` goes back over. */
export function rewindPlan(items: ConversationItem[], id: string): RewindPlan | null {
  const at = items.findIndex((item) => item.id === id);
  const target = items[at];
  if (target?.kind !== "prompt" || !target.text.trim()) return null;
  const later = items.slice(at + 1);
  const paths = editedPaths(later);
  const ran = later.some((item) => item.kind === "tool" && item.what === "run");
  const prompts = later.flatMap((item) => (item.kind === "prompt" ? [item.text] : []));
  return { prompt: target.text, later: prompts, changed: paths.length, ran, paths, checkpoint: target.checkpoint };
}

/** Goes back to before the plan's prompt with Claude Code's own /rewind, driven
 *  as a person would from the keyboard, reading each step off the screen so the
 *  agent's memory and its file checkpoints go back together. `code` restores
 *  the files too. Throws with what went wrong. The phone's twin is
 *  src-tauri/src/remote/rewind.rs. */
export async function rewindAgent(terminalId: string, plan: RewindPlan, code: boolean): Promise<void> {
  const rows = () => screenRows(terminalId);
  const send = (data: string) => sendTerminalInput(terminalId, data);
  const close = async () => {
    // Esc would turn down a question that came up in the list's place.
    const closes = () => showsRewind(rows()) || (showsInput(rows()) && aboveDraft(rows()) === null);
    if (!(await until(closes, 600))) {
      if (heldInput(terminalId) === COMMAND) await send(BACKSPACE.repeat(COMMAND.length));
      return;
    }
    await send(ESC);
    if (!(await until(() => !showsRewind(rows()), 600))) await send(ESC);
    // A key the list missed may have put an old prompt in the input box.
    await emptyInput(terminalId).catch(() => {});
  };
  const fail = async (why: string): Promise<never> => {
    await close();
    throw new Error(why);
  };

  await emptyInput(terminalId);
  await typeCommand(terminalId, COMMAND);
  if (!(await until(() => rewindSelected(rows()), SHOWS_MS))) return fail("Claude didn't open its rewind list.");

  await sleep(TAKES_KEYS_MS);

  const moveUp = async () => {
    const before = rewindList(rows())?.join("\n");
    await send(UP);
    // Two prompts that read the same are told apart by where the marker is.
    return until(() => {
      const shown = rows();
      return rewindList(shown)?.join("\n") !== before ? rewindSelected(shown) : null;
    }, MOVES_MS);
  };
  let passed = 0;
  for (let n = 0; n < MAX_ROWS; n++) {
    const now = (await moveUp()) ?? (n === 0 ? await moveUp() : null);
    if (!now) return fail("That prompt isn't in Claude's rewind list.");
    if (!showsPrompt(now, plan.prompt)) continue;
    // The row is cut to the screen, so later prompts can look the same: the menu
    // says more of it, before anything is restored.
    await send("\r");
    const menu = await until(() => {
      const shown = rows();
      return showsRewindMenu(shown) ? shown : null;
    }, SHOWS_MS);
    if (!menu) return fail("Claude didn't ask what to restore.");
    const quote = rewindQuote(menu) ?? now;
    if (quotesPrompt(quote, plan.prompt)) {
      const alike = plan.later.filter((prompt) => quotesPrompt(quote, prompt)).length;
      if (passed >= alike) return restore(terminalId, code, menu, fail);
      passed++;
    }
    await send(ESC);
    if (!(await until(() => rewindSelected(rows()), SHOWS_MS))) return fail("Claude closed its rewind list.");
    await sleep(TAKES_KEYS_MS);
  }
  return fail("That prompt isn't in Claude's rewind list.");
}

async function restore(
  terminalId: string,
  code: boolean,
  menu: string[],
  fail: (why: string) => Promise<never>,
): Promise<void> {
  const send = (data: string) => sendTerminalInput(terminalId, data);
  const key = rewindOption(menu, code ? RESTORE_BOTH : RESTORE_CHAT);
  if (!key) return fail("Claude has no checkpoint to restore the code from. Rewind the chat only.");
  await send(key);
  if (!(await until(() => !showsRewind(screenRows(terminalId)), RESTORES_MS))) {
    throw new Error("Claude is still restoring. Check the terminal.");
  }
  // Claude puts the prompt back in its input; it goes to lpm's composer instead,
  // so sending it from there doesn't send it twice.
  if (await until(() => heldInput(terminalId), 1500)) await send(CLEAR_INPUT);
}
