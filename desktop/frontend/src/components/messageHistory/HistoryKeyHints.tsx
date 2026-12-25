import { enterHint } from "../../shortcutHints";
import { Kbd } from "../ui/Kbd";

// `picks`: there is a list for the arrow keys to move in.
export function HistoryKeyHints({ picks }: { picks: boolean }) {
  const hints = [...(picks ? [["↑↓", "choose"], [enterHint(), "put in the prompt"]] : []), ["esc", "close"]];
  return (
    <div className="flex shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap border-t border-[var(--border)] px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
      {hints.map(([keys, does]) => (
        <span key={does} className="flex items-center gap-1.5">
          <Kbd>{keys}</Kbd>
          {does}
        </span>
      ))}
    </div>
  );
}
