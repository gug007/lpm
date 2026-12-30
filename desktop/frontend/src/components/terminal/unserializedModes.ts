import type { Terminal } from "@xterm/xterm";

type ModeInternals = {
  _core?: {
    mouseStateService?: { activeEncoding: string };
    coreService?: { kittyKeyboard: { flags: number } };
  };
};

// The modes SerializeAddon leaves out of a snapshot, though a program asks for them
// only once: how a click is written, without which Claude Code can't read it, and the
// keyboard protocol, without which ⌃↵ is a plain Enter.
export function unserializedModes(term: Terminal): string {
  const core = (term as ModeInternals)._core;
  const sgr = core?.mouseStateService?.activeEncoding === "SGR";
  const flags = core?.coreService?.kittyKeyboard.flags ?? 0;
  return (sgr ? "\x1b[?1006h" : "") + (flags ? `\x1b[=${flags}u` : "");
}
