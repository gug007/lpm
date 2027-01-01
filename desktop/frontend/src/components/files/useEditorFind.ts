import type * as monacoNs from "monaco-editor";
import { useCallback, useRef } from "react";
import { useKeyboardShortcut } from "../../hooks/useKeyboardShortcut";
import { blockingDialogOpen } from "../ui/blockingDialog";
import type { PageSearch } from "./pageFinder";

type Editor = monacoNs.editor.IStandaloneCodeEditor;

// The editor takes the chord itself while the cursor is in it.
const FIND = { key: "f", meta: true, shift: false, whileTyping: false, inCodeEditor: false, preventDefault: false };

/** The source editor's own find: ⌘F opens it from anywhere in the tab, and what
 *  was looked for in a file's preview goes on in its source. */
export function useEditorFind(path: string | null, listening: boolean) {
  const editor = useRef<Editor | null>(null);
  const left = useRef<{ path: string; search: PageSearch } | null>(null);
  const shown = useRef(path);
  shown.current = path;

  useKeyboardShortcut(
    FIND,
    (event) => {
      if (!editor.current || blockingDialogOpen()) return;
      event.preventDefault();
      editor.current.focus();
      void editor.current.getAction("actions.find")?.run();
    },
    listening,
  );

  const onReady = useCallback((ready: Editor) => {
    editor.current = ready;
    const from = left.current;
    if (from?.path === shown.current) {
      const { query, options } = from.search;
      const opening = ready.getAction("editor.actions.findWithArgs")?.run({
        searchString: options.regex ? query : query.trim(),
        isRegex: options.regex,
        isCaseSensitive: options.caseSensitive,
      });
      // Kept until then: an editor can be made over as its tab mounts.
      void opening?.then(() => {
        if (left.current === from) left.current = null;
      });
    } else {
      left.current = null;
    }
    return () => {
      if (editor.current === ready) editor.current = null;
    };
  }, []);

  const onLeaveFind = useCallback((of: string, search: PageSearch) => {
    left.current = { path: of, search };
  }, []);

  return { onReady, onLeaveFind };
}
