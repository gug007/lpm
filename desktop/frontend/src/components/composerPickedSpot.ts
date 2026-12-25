import { selectOffsets, setCaretAtOffset } from "./composerCanon";
import { insertPlainText } from "./composerEditKeys";
import { caretOffsetInSerialized, lineBeforeCaret, serializeEditor } from "./composerEditor";

export interface PickedSpot {
  start: number;
  fragment: string;
}

// Where the "@<frag>" of a pick stands, for one whose text takes a moment to load.
export function markPickedSpot(root: HTMLElement): PickedSpot | null {
  const line = lineBeforeCaret(root);
  const caret = caretOffsetInSerialized(root);
  const at = line?.lastIndexOf("@") ?? -1;
  if (line === null || caret === null || at === -1) return null;
  const fragment = line.slice(at);
  return { start: caret - fragment.length, fragment };
}

function findSpot(value: string, { start, fragment }: PickedSpot): number {
  let nearest = -1;
  for (let at = value.indexOf(fragment); at !== -1; at = value.indexOf(fragment, at + 1)) {
    if (nearest === -1 || Math.abs(at - start) < Math.abs(nearest - start)) nearest = at;
  }
  return nearest;
}

// Whether the picked "@<frag>" is still in the text.
export const hasPickedSpot = (root: HTMLElement, spot: PickedSpot): boolean =>
  findSpot(serializeEditor(root), spot) !== -1;

// Put `text` in place of the picked "@<frag>", keeping whatever was typed since
// and the caret with it. False when the fragment is gone.
export function fillPickedSpot(root: HTMLElement, spot: PickedSpot, text: string): boolean {
  const value = serializeEditor(root);
  const at = findSpot(value, spot);
  if (at === -1) return false;
  const end = at + spot.fragment.length;
  const caret = caretOffsetInSerialized(root);
  selectOffsets(root, at, end);
  insertPlainText(root, text);
  if (caret !== null && caret <= at) setCaretAtOffset(root, caret);
  else if (caret !== null && caret > end) {
    setCaretAtOffset(root, serializeEditor(root).length - (value.length - caret));
  }
  return true;
}
