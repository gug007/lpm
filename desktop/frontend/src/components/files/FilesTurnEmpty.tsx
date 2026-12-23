import { FilesScopeNote } from "./FilesScopeNote";
import type { TurnChanges } from "./useLastTurn";

// The Last turn scope with nothing to show: still looking, or no turn that lpm
// saw start and that changed a file.
export function FilesTurnEmpty({ turn }: { turn: TurnChanges }) {
  const text =
    turn.status === "loading"
      ? "Looking for the last turn…"
      : turn.status === "error"
        ? turn.message
        : "No turn to review yet. Once an agent you run in lpm changes files here, they show up on their own.";
  return <FilesScopeNote text={text} />;
}
