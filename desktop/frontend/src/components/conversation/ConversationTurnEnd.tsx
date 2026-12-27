import { Clock } from "lucide-react";
import { formatDuration } from "../../jobsFormat";
import type { TurnEnd } from "../../conversation/rows";
import { ConversationChangedFiles } from "./ConversationChangedFiles";
import { ConversationUndoTurn } from "./ConversationUndoTurn";

// Under a finished turn with no reply to say it: how long the agent worked,
// the files it changed, and undoing it.
export function ConversationTurnEnd({ id, end }: { id: string; end: TurnEnd }) {
  return (
    <div className="flex flex-col gap-2">
      {end.worked !== undefined && (
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Clock size={13} aria-hidden="true" />
          Worked {formatDuration(end.worked)}
        </p>
      )}
      {end.files && end.files.length > 0 && <ConversationChangedFiles id={id} files={end.files} undo={end.undo} />}
      {end.undo && <ConversationUndoTurn undo={end.undo} />}
    </div>
  );
}
