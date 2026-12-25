import { basename } from "../path";
import type { ConversationItem, ToolItem } from "./types";

type Edit = ToolItem & { path: string };

const isEdit = (item: ConversationItem): item is Edit => item.kind === "tool" && item.what === "edit" && !!item.path;

// One marked copy per edit, so one the feed didn't change keeps its identity and
// a view needn't draw it again.
const COPIES = new WeakMap<ToolItem, ToolItem>();

function marked(item: ToolItem): ToolItem {
  let copy = COPIES.get(item);
  if (!copy) {
    copy = { ...item, sharesName: true };
    COPIES.set(item, copy);
  }
  return copy;
}

/** A turn's items, each edit marked `sharesName` when the turn edited another
 *  file of the same name, so its line says which folder it's in. */
export function markSharedNames(turn: ConversationItem[]): ConversationItem[] {
  // The path first seen under each name, or null once another came under it.
  const paths = new Map<string, string | null>();
  let shared = false;
  for (const item of turn) {
    if (!isEdit(item)) continue;
    const name = basename(item.path);
    const seen = paths.get(name);
    if (seen === undefined) paths.set(name, item.path);
    else if (seen !== null && seen !== item.path) {
      paths.set(name, null);
      shared = true;
    }
  }
  if (!shared) return turn;
  return turn.map((item) => (isEdit(item) && paths.get(basename(item.path)) === null ? marked(item) : item));
}
