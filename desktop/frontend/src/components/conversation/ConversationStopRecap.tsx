import { ArrowRight, CircleCheck, Pencil, Square } from "lucide-react";
import { count } from "../../count";
import { filesTotal } from "../../conversation/rows";
import type { StopRecap } from "../../conversation/stopRecap";
import { turnUndoOf } from "../../undoTurn/undoTurn";
import { LineCounts } from "../LineCounts";
import { LINK_BUTTON, PILL_BUTTON, useConversationState } from "./conversationScope";
import { ConversationUndoTurn } from "./ConversationUndoTurn";

const SHOWN_NAMES = 3;

// A turn the reader stopped, at the stop: how far its to-dos got, the files it
// had edited, and the to-do it was about to do. Under the last entry, with the
// agent idle, it offers to go on, or to undo the turn's edits from its prompt,
// or from what lpm saved as the turn started where the agent can't rewind.
export function ConversationStopRecap({
  recap,
  said,
  next,
  onContinue,
}: {
  recap: StopRecap;
  said: string;
  next: boolean;
  onContinue: () => void;
}) {
  const rewind = useConversationState((state) => state.rewind);
  const { todos, files, prompt } = recap;
  const names = files?.slice(0, SHOWN_NAMES).map((file) => file.name).join(", ");
  const more = files && files.length > SHOWN_NAMES ? ` and ${files.length - SHOWN_NAMES} more` : "";
  const undo = next && rewind && prompt && files ? () => rewind(prompt) : undefined;
  const turnUndo = undo ? undefined : turnUndoOf(prompt);
  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)] px-3 py-2.5 text-[12.5px]">
      <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
        <Square size={11} aria-hidden="true" className="shrink-0 fill-current text-[var(--text-muted)]" />
        {said}
      </p>
      <ul className="flex flex-col gap-1 text-[var(--text-secondary)]">
        {todos && (
          <li className="flex items-center gap-2">
            <CircleCheck size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
            {todos.done} of {count(todos.total, "to-do", "to-dos")} done
          </li>
        )}
        {files && (
          <li className="flex min-w-0 items-center gap-2">
            <Pencil size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
            <span className="shrink-0">Edited {count(files.length, "file", "files")}</span>
            <LineCounts
              added={filesTotal(files, "added")}
              removed={filesTotal(files, "removed")}
              className="shrink-0 font-mono text-[11.5px]"
            />
            <span title={files.map((file) => file.name).join(", ")} className="min-w-0 truncate font-mono text-[11.5px] text-[var(--text-muted)]">
              {names}
              {more}
            </span>
          </li>
        )}
        {recap.next && (
          <li className="flex min-w-0 items-center gap-2">
            <ArrowRight size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
            <span className="shrink-0">Next was</span>
            <span className="min-w-0 truncate text-[var(--text-primary)]">{recap.next}</span>
          </li>
        )}
      </ul>
      {next && (
        <div className="mt-1 flex items-center gap-3">
          <button type="button" onClick={onContinue} className={PILL_BUTTON}>
            Continue
          </button>
          {undo && (
            <button type="button" onClick={undo} className={LINK_BUTTON}>
              Undo edits…
            </button>
          )}
          {turnUndo && <ConversationUndoTurn undo={{ ...turnUndo, paths: files?.map((file) => file.path) }} />}
        </div>
      )}
    </div>
  );
}
