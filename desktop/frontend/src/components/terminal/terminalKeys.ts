import type { Terminal } from "@xterm/xterm";
import { isMac } from "../../platform";
import { chordLetter, isAltGraphChar, type KeyEventLike } from "../../keyEvents";
import { isBoundChord } from "../../hooks/useKeyboardShortcut";
import { isImeComposing } from "../../imeComposing";
import { useSettingsStore } from "../../store/settings";

// Whether an interactive terminal hands a key to the app instead of its PTY.
// macOS: every ⌘ chord, once handleMacLineEdit has taken ⌘← ⌘→ ⌘⌫. Elsewhere
// app chords share Ctrl with the shell, so only a chord lpm has bound right
// now leaves, plus Ctrl+Shift+letter — the terminal-app namespace (⌘+letter's
// physical form) that shells never need.
// Plain Ctrl+letter (^C, ^D, ^R, ^W…), Alt chords and AltGr characters stay.
export function terminalYieldsToApp(
  e: KeyEventLike,
  isBound: (e: KeyEventLike) => boolean = isBoundChord,
  mac: boolean = isMac,
): boolean {
  if (mac) return e.metaKey;
  if (e.metaKey) return true;
  if (isAltGraphChar(e)) return false;
  if (!e.ctrlKey && !e.altKey) return false;
  if (isBound(e)) return true;
  return e.ctrlKey && e.shiftKey && !e.altKey && chordLetter(e) !== null;
}

// Read-only terminals (service logs, filter results) have no shell to feed, so
// off macOS every modified key goes to the app; xterm would otherwise turn it
// into a control character and swallow it.
export function readOnlyTerminalYields(e: KeyEventLike, mac: boolean = isMac): boolean {
  return !mac && (e.ctrlKey || e.altKey || e.metaKey);
}

const MAC_LINE_EDIT: Record<string, string> = {
  ArrowLeft: "\x01",
  ArrowRight: "\x05",
  Backspace: "\x15",
};

// ⌘← / ⌘→ / ⌘⌫ go to the start or end of the line or clear it, as in Ghostty
// and VS Code: the shell gets ^A, ^E or ^U. ⌘ alone, so ⌘⌥← still switches tabs
// and ⌘⇧⌫ still deletes the project, and a shortcut the user bound wins.
export function macLineEditBytes(
  e: KeyEventLike,
  isBound: (e: KeyEventLike) => boolean = isBoundChord,
  mac: boolean = isMac,
): string | null {
  if (!mac || !e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return null;
  const bytes = MAC_LINE_EDIT[e.key];
  return bytes && !isBound(e) ? bytes : null;
}

export function handleMacLineEdit(e: KeyboardEvent, term: Pick<Terminal, "input">): boolean {
  const bytes = macLineEditBytes(e);
  if (bytes === null || useSettingsStore.getState().terminalCmdLineKeys === false) return false;
  if (e.defaultPrevented || isImeComposing(e)) return false;
  if (e.type === "keydown") {
    e.preventDefault();
    term.input(bytes, true);
  }
  return true;
}
