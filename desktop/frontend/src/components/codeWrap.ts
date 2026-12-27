import { useSettingsStore } from "../store/settings";
import { isProseLang } from "./codeBlockInfo";

// The longest a line can be and still fit a code block on a phone. lpm Link
// draws the line the same, so a block offers Wrap on both or on neither.
const WRAP_FROM = 40;

// Whether a line may run past the block's edge.
export function hasLongLine(code: string): boolean {
  let start = 0;
  for (;;) {
    const end = code.indexOf("\n", start);
    if ((end === -1 ? code.length : end) - start > WRAP_FROM) return true;
    if (end === -1) return false;
    start = end + 1;
  }
}

/** Words already wrap. */
export const offersWrap = (code: string, lang: string): boolean => !isProseLang(lang) && hasLongLine(code);

/** The same for a diff, by what its lines say without their signs. */
export const diffOffersWrap = (diff: string): boolean => hasLongLine(diff.replace(/^(@@.*|[-+ ])/gm, ""));

export const useCodeWrap = () => useSettingsStore((s) => s.codeWrap === true);

export function setCodeWrap(on: boolean): void {
  void useSettingsStore.getState().update({ codeWrap: on || undefined });
}
