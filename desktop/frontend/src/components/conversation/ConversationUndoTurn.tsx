import { Undo2 } from "lucide-react";
import { UndoTurnDialog } from "../../undoTurn/UndoTurnDialog";
import { WAIT_FOR_AGENT, type TurnUndo } from "../../undoTurn/undoTurn";
import { useUndoTurn } from "../../undoTurn/useUndoTurn";
import { Tooltip } from "../ui/Tooltip";
import { useConversationScope, useConversationState } from "./conversationScope";

const LABEL = "Undo this turn";

// Under a finished turn whose files lpm saved before it started: takes back
// what the turn changed, after saying what goes. Held while the agent works,
// since it may be changing the same files. `inline` is words in the reply's
// line, just "Undo" where it comes right `afterFiles`.
export function ConversationUndoTurn({
  undo,
  inline,
  afterFiles,
}: {
  undo: TurnUndo;
  inline?: boolean;
  afterFiles?: boolean;
}) {
  const { projectName, terminalId, edit } = useConversationScope();
  const working = useConversationState((state) => state.live);
  const { ask, checking, start, answer } = useUndoTurn(edit);
  if (!terminalId) return null;
  const held = working || checking;
  const look = inline
    ? "ml-0.5 -mr-1 h-5 rounded px-1 text-[11.5px]"
    : "gap-1.5 self-start rounded-md px-1.5 py-0.5 text-xs";
  return (
    <>
      <Tooltip content={working ? WAIT_FOR_AGENT : LABEL} side="bottom">
        <button
          type="button"
          data-find-skip
          aria-label={LABEL}
          aria-disabled={held}
          onClick={() => {
            if (!held) void start({ projectName, terminalId, checkpoint: undo.checkpoint, prompt: undo.prompt });
          }}
          className={`flex shrink-0 items-center text-[var(--text-muted)] ${look} ${
            held ? "cursor-default opacity-50" : "hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          }`}
        >
          {!inline && <Undo2 size={13} aria-hidden="true" />}
          {afterFiles ? "Undo" : LABEL}
        </button>
      </Tooltip>
      <UndoTurnDialog ask={ask} onAnswer={answer} />
    </>
  );
}
