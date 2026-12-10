import { useEffect, useState } from "react";
import { AgentCheckpoints } from "../../bridge/commands";
import { Modal } from "../components/ui/Modal";
import { relativeAgo } from "../relativeTime";
import { UndoTurnDialog } from "./UndoTurnDialog";
import { messageOf, turnLabel, type TurnCheckpoint } from "./undoTurn";
import { useUndoTurn } from "./useUndoTurn";

// "Undo last turn…" from a pane's menu, for an agent whose turns aren't shown
// as a chat: its recent turns lpm can undo, newest first, then the same
// question the chat asks.
export function UndoTurnPicker({
  projectName,
  terminalId,
  onClose,
}: {
  projectName: string;
  terminalId: string;
  onClose: () => void;
}) {
  const [turns, setTurns] = useState<TurnCheckpoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { ask, checking, start, answer } = useUndoTurn();
  const [picked, setPicked] = useState(false);

  useEffect(() => {
    let live = true;
    AgentCheckpoints(projectName, terminalId).then(
      (list) => live && setTurns(list),
      (e) => live && setError(messageOf(e)),
    );
    return () => {
      live = false;
    };
  }, [projectName, terminalId]);

  const pick = (turn: TurnCheckpoint) => {
    setPicked(true);
    void start({ projectName, terminalId, checkpoint: turn.id }).then((asked) => {
      if (!asked) onClose();
    });
  };
  const empty = turns !== null && turns.length === 0;
  return (
    <>
      <Modal
        open={!picked}
        onClose={onClose}
        contentClassName="w-[360px] rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-5 shadow-xl"
      >
        <h3 className="text-base font-semibold text-[var(--text-primary)]">Undo a turn</h3>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {error ?? (empty ? "lpm has no turns of this agent to undo. It saves the files as each turn starts, in a Git repository." : "Pick a turn to take back what it changed.")}
        </p>
        {turns && turns.length > 0 && (
          <ul className="mt-3 flex max-h-72 flex-col gap-0.5 overflow-y-auto">
            {turns.map((turn) => (
              <li key={turn.id}>
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => pick(turn)}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
                >
                  <span>Started {relativeAgo(Math.floor(turn.at / 1000))}</span>
                  <span className="shrink-0 text-xs text-[var(--text-muted)]">{turnLabel(turn)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            Cancel
          </button>
        </div>
      </Modal>
      <UndoTurnDialog
        ask={ask}
        onAnswer={(go) => {
          answer(go);
          onClose();
        }}
      />
    </>
  );
}
