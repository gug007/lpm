import type { KeyboardShortcut } from "../hooks/useKeyboardShortcut";

// ⌘K on macOS, Ctrl+Shift+K elsewhere (keys.ts toPhysical). ⌃K stays the
// shell's, and the file editor keeps ⌘K for its own two-key chords.
export const PALETTE_CHORD: KeyboardShortcut = {
  key: "k",
  meta: true,
  shift: false,
  alt: false,
  cmdOnly: true,
  inCodeEditor: false,
};
