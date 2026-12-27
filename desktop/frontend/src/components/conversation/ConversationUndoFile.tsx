import { Undo2 } from "lucide-react";
import { WAIT_FOR_AGENT } from "../../undoTurn/undoTurn";
import { Tooltip } from "../ui/Tooltip";
import { ICON_BUTTON, useConversationState } from "./conversationScope";

// On a changed file's row, shown while the pointer or the focus is in it: takes
// back what the turn did to that file alone. Held while the agent works.
export function ConversationUndoFile({ path, checking, onUndo }: { path: string; checking: boolean; onUndo: () => void }) {
  const working = useConversationState((state) => state.live);
  const held = working || checking;
  return (
    <Tooltip
      content={working ? WAIT_FOR_AGENT : "Undo this file"}
      side="bottom"
      triggerClassName="hidden group-focus-within/file:inline-flex group-hover/file:inline-flex"
    >
      <button
        type="button"
        aria-label={`Undo ${path}`}
        aria-disabled={held}
        onClick={() => {
          if (!held) onUndo();
        }}
        className={`flex ${ICON_BUTTON} ${held ? "cursor-default opacity-50" : ""}`}
      >
        <Undo2 size={13} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
