import { allCommands, sameCommand, type CommandRef, type LpmCommand } from "../../lpmCommands";
import { useLpmCommandsStore } from "../../store/lpmCommands";

// What saving an edit wrote: the skill it was, null for a new one, and the one it
// is now, which has another name or folder when the edit changed them.
export interface SavedSkill {
  was: CommandRef | null;
  is: CommandRef;
}

// Which skill `c` is once `saved` is in place.
export function refAfterSave(c: CommandRef, saved: SavedSkill | null): CommandRef {
  return saved && sameCommand(c, saved.was) ? saved.is : c;
}

// The skill a row clicked before a save stands for now, as the project's lists
// hold it, or null when it's gone.
export function skillAfterSave(project: string, c: CommandRef, saved: SavedSkill | null): LpmCommand | null {
  const lists = useLpmCommandsStore.getState().byProject[project];
  const ref = refAfterSave(c, saved);
  return (lists && allCommands(lists).find((now) => sameCommand(now, ref))) ?? null;
}
