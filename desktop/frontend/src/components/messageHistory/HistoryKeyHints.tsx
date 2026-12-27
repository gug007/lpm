import { enterHint, primaryHint } from "../../shortcutHints";
import { Kbd } from "../ui/Kbd";
import type { HistoryReading } from "./useHistoryReading";

interface HistoryKeyHintsProps {
  // There is a list for the keys to act in.
  picks: boolean;
  reading: HistoryReading;
  // The highlighted message's tab is still open.
  tab: boolean;
}

export function HistoryKeyHints({ picks, reading, tab }: HistoryKeyHintsProps) {
  const hints: [string, string][] = [];
  if (picks) {
    hints.push(["↑↓", "choose"], [enterHint(), "put in the prompt"]);
    if (reading.open) hints.push(["←", "show less"]);
    else if (reading.cut) hints.push(["→", "show all"]);
    if (tab) hints.push([enterHint({ meta: true }), "show its tab"]);
    hints.push([primaryHint("c"), "copy"]);
  }
  hints.push(["esc", "close"]);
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
