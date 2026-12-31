import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import type { FolderListing } from "../components/FolderListModal";
import { isImeComposing } from "../imeComposing";
import { asParent, completion, joinFolder, matchFolders, sameFolder, splitTyped } from "../folderPath";

/** How long typing rests before a folder that isn't the one listed is asked for. */
const TYPING_MS = 350;

/** The path field over a list of another machine's folders. The list shows the
 *  folder typed so far, narrowed by the name after it; opening one, from the
 *  list or by its path, writes it into the field. */
export function useFolderPath(listing: FolderListing | null, openFolder: (path: string) => void) {
  const [text, setText] = useState("");
  const current = listing?.path ?? "";
  // What was asked for, and whether the field was still being typed in then.
  const asked = useRef<{ path: string; typing: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ask = (path: string, typing: boolean) => {
    clearTimeout(timer.current);
    asked.current = { path, typing };
    openFolder(path);
  };

  useEffect(() => {
    const answer = asked.current;
    asked.current = null;
    if (!listing) return setText("");
    setText((typed) => {
      const { folder, name } = splitTyped(typed);
      if (answer?.typing) return folder === answer.path ? joinFolder(listing.path, name) : typed;
      // The home folder, listed once something else was typed already.
      return answer || !typed ? asParent(listing.path) : typed;
    });
  }, [listing]);

  const { folder, name } = splitTyped(text);
  const here = !!current && folder !== null && sameFolder(folder, current);
  const shown = here ? matchFolders(listing?.dirs ?? [], name) : (listing?.dirs ?? []);
  const ghost = here ? completion(shown, name) : "";
  const spelled = (same: (dir: string) => boolean) => (here && name ? shown.find(same) : undefined);
  const exact = spelled((dir) => dir === name) ?? spelled((dir) => dir.toLowerCase() === name.toLowerCase());

  const type = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    const { folder } = splitTyped(next);
    if (folder === null || (current && sameFolder(folder, current)) || asked.current?.path === folder) return;
    if (next === folder && next !== "~") ask(folder, true);
    else timer.current = setTimeout(() => ask(folder, true), TYPING_MS);
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").trim();
    if (!/^(\/|~|[a-z]:[/\\])/i.test(pasted) || /\n/.test(pasted)) return;
    event.preventDefault();
    setText(pasted);
    ask(pasted, false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isImeComposing(event)) return;
    if (event.key === "Tab" && !event.shiftKey && ghost) {
      event.preventDefault();
      ask(joinFolder(current, shown[0]), false);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (here && !name) return;
      const target = here && shown.length > 0 ? joinFolder(current, exact ?? shown[0]) : text.trim();
      if (target) ask(target, false);
    }
  };

  return {
    text,
    shown,
    ghost,
    narrowed: here && name !== "",
    // The typed name none of the folders has.
    unmatched: here && shown.length === 0 && name ? name : "",
    // The folder the field names, null while it names none that is known.
    chosen: !here ? null : !name ? current : exact ? joinFolder(current, exact) : null,
    type,
    onPaste,
    onKeyDown,
    open: (path: string) => ask(path, false),
  };
}
