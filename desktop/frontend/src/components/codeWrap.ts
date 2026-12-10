import { useSettingsStore } from "../store/settings";
import { isProseLang } from "./codeBlockInfo";

// The longest a line can be and still fit a code block on a phone. lpm Link
// draws the line the same, so a block offers Wrap on both or on neither.
const WRAP_FROM = 40;

// Code with a line that may run past the block's edge offers Wrap. Words
// already wrap.
export function offersWrap(code: string, lang: string): boolean {
  if (isProseLang(lang)) return false;
  let start = 0;
  for (;;) {
    const end = code.indexOf("\n", start);
    if ((end === -1 ? code.length : end) - start > WRAP_FROM) return true;
    if (end === -1) return false;
    start = end + 1;
  }
}

export const useCodeWrap = () => useSettingsStore((s) => s.codeWrap === true);

export function setCodeWrap(on: boolean): void {
  void useSettingsStore.getState().update({ codeWrap: on || undefined });
}
