import { lineChanges, type LineChange } from "./lineDiff";

const CONFLICT_START = "<<<<<<< ";
const CONFLICT_MIDDLE = "=======";
const CONFLICT_END = ">>>>>>> ";

export interface Merged {
  text: string;
  // Whether both sides changed the same lines, so the text marks them.
  marked: boolean;
}

const isInsert = (c: LineChange) => c.from === c.to;

function clash(a: LineChange, b: LineChange): boolean {
  if (isInsert(a) && isInsert(b)) return a.from === b.from;
  return a.from < b.to && b.from < a.to;
}

const startsEntry = (lines: string[]) => lines.find((l) => l.trim())?.trimStart().startsWith("#") ?? false;

const bare = (text: string): string[] => text.replace(/\n+$/, "").split("\n");

/** Whether a text still has both sides of a clash to choose from. */
export const hasConflictMarks = (text: string): boolean => 
  text.split("\n").some((l) => l.startsWith(CONFLICT_START) || l.startsWith(CONFLICT_END));

/** `theirs` with what `mine` changed since `base` in it. Where both changed the
 *  same lines, both stay between marks that carry `who`. Lines each side added
 *  at one place are both kept: mine first when they go on under the entry above,
 *  after theirs when they start an entry of their own. */
export function mergeTexts(base: string, mine: string, theirs: string, who: { mine: string; theirs: string }): Merged {
  const lines = { base: bare(base), mine: bare(mine), theirs: bare(theirs) };
  const left = lineChanges(lines.base, lines.mine).map((c) => ({ ...c, mine: true }));
  const right = lineChanges(lines.base, lines.theirs).map((c) => ({ ...c, mine: false }));
  const all = [...left, ...right].sort((a, b) => a.from - b.from || a.to - b.to);
  const out: string[] = [];
  let at = 0;
  let marked = false;
  for (let i = 0; i < all.length; ) {
    const group = [all[i++]];
    while (i < all.length && group.some((c) => clash(c, all[i]))) group.push(all[i++]);
    const from = group[0].from;
    const to = Math.max(...group.map((c) => c.to));
    out.push(...lines.base.slice(at, from));
    at = to;
    const side = (isMine: boolean) => {
      const text = isMine ? lines.mine : lines.theirs;
      const said: string[] = [];
      let read = from;
      for (const c of group) {
        if (c.mine !== isMine) continue;
        said.push(...lines.base.slice(read, c.from), ...text.slice(c.start, c.end));
        read = c.to;
      }
      return [...said, ...lines.base.slice(read, to)];
    };
    const [ours, others] = [side(true), side(false)];
    if (!group.some((c) => c.mine)) out.push(...others);
    else if (group.every((c) => c.mine) || ours.join("\n") === others.join("\n")) out.push(...ours);
    else if (group.every(isInsert)) out.push(...(startsEntry(ours) ? [...others, ...ours] : [...ours, ...others]));
    else {
      marked = true;
      out.push(CONFLICT_START + who.theirs, ...others, CONFLICT_MIDDLE, ...ours, CONFLICT_END + who.mine);
    }
  }
  out.push(...lines.base.slice(at));
  return { text: `${out.join("\n")}\n`, marked };
}
