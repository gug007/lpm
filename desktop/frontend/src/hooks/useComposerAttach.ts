import { useRef, type RefObject } from "react";
import { PickFiles } from "../../bridge/commands";
import { errorText } from "../errorText";
import { toast } from "../notifications/toast";
import { caretOffsetInSerialized, placeCaretAtSerializedOffset, serializeEditor } from "../components/composerEditor";

interface ComposerAttach {
  editorRef: RefObject<HTMLElement | null>;
  // The prompt in the field while the dialog is open may not be the one it was opened from.
  promptId: () => string;
  locked: () => boolean;
  add: (paths: string[]) => void;
}

// Files picked in the system's dialog, put where the cursor was when it opened:
// WebKit forgets the field's selection while another window has the keyboard.
export function useComposerAttach({ editorRef, promptId, locked, add }: ComposerAttach): () => Promise<void> {
  const open = useRef(false);
  return async () => {
    const editor = editorRef.current;
    if (!editor || open.current || locked()) return;
    const at = { prompt: promptId(), text: serializeEditor(editor), caret: caretOffsetInSerialized(editor) };
    open.current = true;
    const paths = await PickFiles()
      .catch((err) => {
        toast.error(`Couldn't open the file dialog: ${errorText(err)}`);
        return [];
      })
      .finally(() => {
        open.current = false;
      });
    if (!editor.isConnected || locked()) return;
    editor.focus();
    if (at.caret !== null && at.prompt === promptId() && at.text === serializeEditor(editor)) {
      placeCaretAtSerializedOffset(editor, at.caret);
    }
    if (paths?.length) add(paths);
  };
}
