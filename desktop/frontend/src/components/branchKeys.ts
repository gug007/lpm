import { chordLabel, matchesChord, type Chord } from "../keys";
import { isMac } from "../platform";
import { enterHint } from "../shortcutHints";

export type BranchKeyAction = "rename" | "delete" | "copy" | "openBranch" | "openPr";

type KeyEventLike = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey"> & {
  code?: string;
};

// ⌘R / ⌘⌫ / ⌘C on macOS; elsewhere Ctrl+Shift, so Ctrl+Backspace still
// deletes a word in the search box. The pull request takes ⌘⌥O because ⌘⇧O
// opens the Skills tab.
function chords(mac: boolean): Record<BranchKeyAction, Chord> {
  return {
    rename: { key: "r", meta: true },
    delete: mac ? { key: "Backspace", meta: true } : { key: "Backspace", meta: true, shift: true },
    copy: { key: "c", meta: true },
    openBranch: { key: "o", meta: true },
    openPr: { key: "o", meta: true, alt: true },
  };
}

const ORDER: BranchKeyAction[] = ["rename", "delete", "copy", "openBranch", "openPr"];

// ⌥ composes a character on macOS ("ø" for ⌥O), and AltGr does on some
// layouts elsewhere, so a chord with ⌥ also matches the physical key.
function matches(e: KeyEventLike, chord: Chord, mac: boolean): boolean {
  if (matchesChord(e, chord, mac)) return true;
  if (!chord.alt || !e.code?.startsWith("Key")) return false;
  return matchesChord({ ...e, key: e.code.slice(3) }, chord, mac);
}

export function branchKeyAction(e: KeyEventLike, mac: boolean = isMac): BranchKeyAction | null {
  const map = chords(mac);
  return ORDER.find((a) => matches(e, map[a], mac)) ?? null;
}

export function branchKeyLabel(action: BranchKeyAction, mac: boolean = isMac): string {
  return chordLabel(chords(mac)[action], mac);
}

export function branchKeyHints(mac: boolean = isMac): { keys: string; label: string }[] {
  return [
    { keys: enterHint({}, "↵", mac), label: "switch" },
    { keys: branchKeyLabel("rename", mac), label: "rename" },
    { keys: branchKeyLabel("delete", mac), label: "delete" },
    { keys: branchKeyLabel("copy", mac), label: "copy name" },
  ];
}
