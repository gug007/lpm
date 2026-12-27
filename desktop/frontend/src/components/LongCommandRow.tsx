import { span } from "../keepAwake";
import type { LongCommand } from "../quitCommands";

/** One command in the quit question: where it runs, its line and for how long. */
export function LongCommandRow({ command: { place, command, since } }: { command: LongCommand }) {
  return (
    <li className="flex items-baseline gap-2">
      <span className="min-w-0 shrink-0 max-w-[45%] truncate text-[var(--text-primary)]">{place}</span>
      <span title={command} className="min-w-0 truncate font-mono text-xs text-[var(--text-muted)]">
        {command}
      </span>
      {since !== null && (
        <span className="shrink-0 text-xs text-[var(--text-muted)]">
          {span(Math.floor((Date.now() - since) / 60_000))}
        </span>
      )}
    </li>
  );
}
