import type { RefObject } from "react";
import { toast } from "../notifications/toast";
import { DeleteMemorySession, RenameMemorySession } from "../../bridge/commands";
import type { InputComposerMemorySource, InputComposerMemoryState } from "../hooks/useInputComposerMemory";
import type { MentionItem } from "../mentions";
import { memoryInvocation } from "../terminalMemory";
import { ComposerMemoryButton } from "./ComposerMemoryButton";
import { MemoryPreviewPopover } from "./MemoryPreviewPopover";
import { insertSpacedAtCaret } from "./composerEditor";

interface InputComposerMemoryProps extends InputComposerMemorySource {
  state: InputComposerMemoryState;
  editorRef: RefObject<HTMLDivElement | null>;
  onInserted: () => void;
}

// The terminal composer's memory list for a prompt box that isn't a terminal:
// picking a session writes its skill invocation into the prompt, so the agent
// that later runs it continues — or starts — that session.
export function InputComposerMemory({ project, agent, state, editorRef, onInserted }: InputComposerMemoryProps) {
  const pick = (item: MentionItem) => {
    const editor = editorRef.current;
    if (editor && insertSpacedAtCaret(editor, memoryInvocation(agent, item.insert))) onInserted();
  };

  const remove = async (item: MentionItem) => {
    try {
      await DeleteMemorySession(project, item.insert);
      state.reload();
    } catch (err) {
      toast.error(`Couldn't delete memory: ${String(err)}`);
    }
  };

  const rename = async (item: MentionItem, name: string) => {
    try {
      await RenameMemorySession(project, item.insert, name);
      state.reload();
    } catch (err) {
      toast.error(`Couldn't rename memory: ${String(err)}`);
    }
    editorRef.current?.focus();
  };

  return (
    <>
      <ComposerMemoryButton
        projectName={project}
        sessions={state.items}
        infoById={state.byId}
        onOpen={state.reload}
        onPick={pick}
        onRename={(item, name) => void rename(item, name)}
        onDelete={(item) => void remove(item)}
      />
      {state.preview && (
        <MemoryPreviewPopover session={state.byId.get(state.preview.id)} anchor={state.preview.rect} />
      )}
    </>
  );
}
