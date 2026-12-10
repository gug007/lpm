import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { undoConfirm, undoText, undoTitle } from "./undoTurn";
import type { UndoAsk } from "./useUndoTurn";

// Asks before a turn is undone, saying what goes back and what stays.
export function UndoTurnDialog({ ask, onAnswer }: { ask: UndoAsk | null; onAnswer: (go: boolean) => void }) {
  const plan = ask?.plan;
  return (
    <ConfirmDialog
      open={ask !== null}
      title={plan ? undoTitle(plan) : undefined}
      body={
        plan ? (
          <div className="flex flex-col gap-2">
            {undoText(plan, ask?.target.prompt).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ) : null
      }
      confirmLabel={plan ? undoConfirm(plan) : "Undo turn"}
      variant={plan && !plan.applies ? "destructive" : "default"}
      widthClassName="w-[400px]"
      onConfirm={() => onAnswer(true)}
      onCancel={() => onAnswer(false)}
    />
  );
}
