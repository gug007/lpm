import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { undoConfirm, undoText, undoTitle } from "./undoTurn";
import { UndoTurnFiles } from "./UndoTurnFiles";
import type { UndoAsk } from "./useUndoTurn";

// Asks before a turn, or one file of it, is undone, saying what goes back and
// what stays.
export function UndoTurnDialog({ ask, onAnswer }: { ask: UndoAsk | null; onAnswer: (go: boolean) => void }) {
  const plan = ask?.plan;
  return (
    <ConfirmDialog
      open={ask !== null}
      title={plan ? undoTitle(plan, ask.target) : undefined}
      body={
        plan ? (
          <div className="flex flex-col gap-2">
            {undoText(plan, ask.target).map((line) => (
              <p key={line}>{line}</p>
            ))}
            {!ask.target.file && plan.list && <UndoTurnFiles files={plan.list} total={plan.files} />}
          </div>
        ) : null
      }
      confirmLabel={plan ? undoConfirm(plan, ask.target) : "Undo turn"}
      variant={plan && !plan.applies ? "destructive" : "default"}
      widthClassName="w-[400px]"
      onConfirm={() => onAnswer(true)}
      onCancel={() => onAnswer(false)}
    />
  );
}
