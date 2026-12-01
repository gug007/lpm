import { isMac } from "../../platform";
import { enterHint } from "../../shortcutHints";

const KEY = "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-[var(--border)] px-1 font-sans text-[10.5px] text-[var(--text-secondary)]";

// The list's keys, shown while it has focus (its parent is `group/list`).
export function TodoKeyHints({ search }: { search: boolean }) {
  const hints: [string[], string][] = [
    [["↑", "↓"], "move"],
    [[isMac ? "⌥↑↓" : "Alt+↑↓"], "reorder"],
    [["Space"], "done"],
    [["↵"], "open"],
    [[enterHint({ meta: true })], "run"],
    [["N"], "new"],
    ...(search ? ([[["/"], "search"]] as [string[], string][]) : []),
    [[isMac ? "⌫" : "Del"], "delete"],
  ];
  return (
    <div aria-hidden className="hidden flex-wrap items-center gap-x-3 gap-y-1 px-2.5 pt-3 text-[11px] text-[var(--text-muted)] group-focus-within/list:flex">
      {hints.map(([keys, what]) => (
        <span key={what} className="inline-flex items-center gap-1">
          {keys.map((k) => (
            <kbd key={k} className={KEY}>
              {k}
            </kbd>
          ))}
          {what}
        </span>
      ))}
    </div>
  );
}
