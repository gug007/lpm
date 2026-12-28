import { Unicode11Addon } from "@xterm/addon-unicode11";
import type { IUnicodeVersionProvider, Terminal } from "@xterm/xterm";

// The addon hands its table only to a terminal it is loaded into. Reading that one
// keeps a row as wide here as on the screens that load it. The Mac's own terminal
// (src-tauri/src/termwidth.rs) holds a copy.
let table!: IUnicodeVersionProvider;
const unicode = { register: (provider: IUnicodeVersionProvider) => void (table = provider) };
new Unicode11Addon().activate({ unicode } as unknown as Terminal);

const SOFT_HYPHEN = 0xad;

/** How many columns a terminal draws `cp` over. */
export function charWidth(cp: number): number {
  return cp === SOFT_HYPHEN ? 0 : table.wcwidth(cp);
}

/** How many columns a terminal draws `text` over. */
export function textWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += charWidth(ch.codePointAt(0)!);
  return width;
}
