import { useAppStore } from "../../store/app";
import { useTerminalTitles } from "../../store/terminalTitles";
import { waitingTab, type Todo } from "../../todos";
import { TODO_SMALL } from "./todoStyles";

// A to-do sitting unsent in a tab's prompt box: where, and the way there.
export function TodoWaitingNote({ todo }: { todo: Todo }) {
  const at = waitingTab(todo);
  const name = useTerminalTitles((s) => (at ? s.byProject[at.project]?.[at.tab] : undefined));
  if (!at) return null;
  return (
    <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
      <span className="min-w-0 flex-1">Waiting in {name || "a tab"}, unsent. Send it there to run it.</span>
      <button type="button" onClick={() => useAppStore.getState().focusProjectTerminal(at.project, at.tab)} className={TODO_SMALL}>
        Open tab
      </button>
    </div>
  );
}
