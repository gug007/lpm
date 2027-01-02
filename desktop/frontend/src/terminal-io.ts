import { WriteTerminal } from "../bridge/commands";
import { notePeerStopKey } from "./peer/stopKey";

// WKWebView IPC drops certain high bytes (notably 0xD1) in JS→Go
// string transit on some macOS configs, corrupting Russian/Cyrillic input.
// When data contains any non-ASCII byte, we hex-encode the UTF-8 and prefix
// with a marker so the Go side can decode it. ASCII-only input (the hot path)
// passes through unchanged with zero overhead.
const HEX_MARKER = "\x00HEX:";

const encoder = new TextEncoder();

const HEX_TABLE: string[] = new Array(256);
for (let i = 0; i < 256; i++) HEX_TABLE[i] = i.toString(16).padStart(2, "0");

// For bash, zsh and fish alike. Fish also reads \' and \\ inside single quotes, so
// a backslash it would take goes in double quotes, which they all read the same.
export function shellQuote(s: string): string {
  if (!/[^a-zA-Z0-9_./:~-]/.test(s)) return s;
  const quoted = s.replace(/\\{2,}|\\(?='|$)|'/g, (m) =>
    m === "'" ? "'\\''" : `'"${m.replaceAll("\\", "\\\\")}"'`,
  );
  return `'${quoted}'`;
}

/** Has the agent in `id` copy what is selected in its own screen: the Ctrl+C it
 *  copies on, said to be one, as any other stops its turn. */
export const copyInAgent = (id: string): Promise<void> => WriteTerminal(id, "\x03", undefined, true);

/** The same in OpenCode, which doesn't say when it has text selected. It copies on
 *  Ctrl+Shift+C too, and with nothing selected that does nothing, where a Ctrl+C
 *  would clear what's typed or quit it. */
export const copyInOpenCode = (id: string): Promise<void> => WriteTerminal(id, "\x1b[99;6u");

export function sendTerminalInput(id: string, data: string): Promise<void> {
  notePeerStopKey(id, data);
  for (let i = 0; i < data.length; i++) {
    if (data.charCodeAt(i) > 0x7f) {
      const bytes = encoder.encode(data);
      const parts = new Array<string>(bytes.length);
      for (let j = 0; j < bytes.length; j++) parts[j] = HEX_TABLE[bytes[j]];
      return WriteTerminal(id, HEX_MARKER + parts.join(""));
    }
  }
  return WriteTerminal(id, data);
}

const ENTER = "\r";
/** Ctrl+Enter, for a program that asked for the Kitty keyboard mode. */
const CTRL_ENTER = "\x1b[13;5u";

/** The Enter that sends a message typed for an agent, or that one `again` when nothing
 *  came of it. The computer it runs on presses it by its screen as it is now: a
 *  question that came up meanwhile would take it as an answer. `now` presses
 *  Ctrl+Enter, with which Claude at work takes the message at once; a computer on an
 *  older lpm presses Enter all the same. */
export function sendMessageEnter(id: string, again: boolean, now = false): Promise<void> {
  const key = now ? CTRL_ENTER : ENTER;
  notePeerStopKey(id, key);
  return WriteTerminal(id, key, again);
}
