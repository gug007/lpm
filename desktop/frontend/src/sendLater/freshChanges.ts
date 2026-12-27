import { findChips } from "../components/composerChips";
import { findFreshChanges, freshChanges, hasFreshChanges } from "../components/freshChanges";
import { diffBlock, uncommittedFiles } from "../mentionGitCapture";
import { useAppStore } from "../store/app";
import { rememberedChips } from "../store/composerChipMemory";

// What a prompt has to say in place of a diff there is none of any more.
const NOTHING_LEFT = "Uncommitted changes: nothing was left to commit when this was sent.\n";
const ONLY_LEFT_OUT = "Uncommitted changes: only files left out on purpose had any when this was sent.\n";
const UNREADABLE = "Uncommitted changes: they couldn't be read when this was sent, so read them with git.\n";

// The prompt as it waits to go out: each capture of the uncommitted changes in it
// becomes a mention of them, read again once it goes. Logs, commits and pasted
// text stay as they were captured.
export function keepChangesFresh(text: string, terminalId: string): string {
  const chips = findChips(text, { projects: new Map(), saved: rememberedChips(terminalId) });
  let out = "";
  let at = 0;
  for (const { start, end, spec } of chips) {
    const { branch, files, allFiles = [], leftOut } = spec.source ?? {};
    if (spec.kind !== "diff" || branch || leftOut) continue;
    const without = files ? allFiles.filter((path) => !files.includes(path)) : [];
    if (without.some((path) => /[`\n]/.test(path))) continue;
    out += text.slice(at, start) + freshChanges(without);
    at = end;
  }
  return out + text.slice(at);
}

async function changesNow(cwd: string, leftOut: string[]): Promise<string> {
  try {
    const changed = await uncommittedFiles(cwd);
    const block = await diffBlock(cwd, changed.filter((path) => !leftOut.includes(path)));
    return block || (changed.length > 0 && leftOut.length > 0 ? ONLY_LEFT_OUT : NOTHING_LEFT);
  } catch {
    return UNREADABLE;
  }
}

/** The prompt as it goes out: its mentions of the uncommitted changes in `cwd`
 *  replaced by the diff there is now. */
export async function readFreshChanges(text: string, cwd: string): Promise<string> {
  if (!hasFreshChanges(text)) return text;
  let out = "";
  let at = 0;
  for (const { start, end, spec } of findFreshChanges(text)) {
    out += text.slice(at, start) + (await changesNow(cwd, spec.source?.leftOut ?? []));
    at = end;
  }
  return out + text.slice(at);
}

export const projectRootOf = (projectName: string): string =>
  useAppStore.getState().projects.find((p) => p.name === projectName)?.root ?? "";
