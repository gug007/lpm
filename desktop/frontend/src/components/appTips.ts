import { resolveHotkey, type HotkeyId } from "../hotkeys";
import { chordLabel, type Chord } from "../keys";
import { enterHint } from "../shortcutHints";
import { parseShortcut } from "../shortcutParse";

export type TipSegment = string | { kbd: string };

export interface AppTip {
  id: string;
  segments: TipSegment[];
  // The lesson that shows it at work, offered on the tip's card.
  lesson?: string;
}

const cmd = (key: string, mods: Omit<Chord, "key"> = {}) => ({ kbd: chordLabel({ key, meta: true, ...mods }) });
const enter = (mods: Omit<Chord, "key"> = {}) => ({ kbd: enterHint(mods) });

function hotkey(id: HotkeyId) {
  const parsed = parseShortcut(resolveHotkey(undefined, id));
  return { kbd: parsed ? chordLabel(parsed) : "" };
}

export const APP_TIPS: AppTip[] = [
  { id: "newline", segments: ["Press ", enter({ shift: true }), " to add a new line without sending"], lesson: "CeCJYMt6c_c" },
  {
    id: "mention",
    segments: ["Type ", { kbd: "@" }, " to mention files, branches, changes, or terminals"],
    lesson: "CeCJYMt6c_c",
  },
  { id: "new-terminal", segments: ["Press ", cmd("t"), " to open a fresh terminal tab"] },
  { id: "cycle-tabs", segments: ["Press ", hotkey("tabSwitchPrev"), " / ", hotkey("tabSwitchNext"), " to jump between terminals and services"] },
  {
    id: "review-diff",
    segments: ["Press ", cmd("r", { shift: true }), " to review every uncommitted change as one diff"],
    lesson: "052osNYl05U",
  },
  { id: "bulk-duplicate", segments: ["Right-click a project and Duplicate to work in parallel"], lesson: "CIg-rOI1rR4" },
];

// A per-mount shuffle keeps the first tip from always being the same one.
export function shuffledTips<T>(tips: readonly T[], seed: number): T[] {
  const out = tips.slice();
  for (let i = out.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const j = seed % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
