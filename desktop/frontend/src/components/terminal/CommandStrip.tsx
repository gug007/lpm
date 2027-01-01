import { formatDuration } from "../../jobsFormat";
import { ArrowUpIcon } from "../icons";
import { CommandMarkIcon } from "./CommandMarkIcon";
import type { CommandAbove } from "./commandOutput";

interface CommandStripProps {
  above: CommandAbove;
  onGo: () => void;
}

function ending({ code, ms }: CommandAbove): string {
  // Quicker than that would read "0s".
  const took = ms !== undefined && ms >= 500 ? formatDuration(ms / 1000) : "";
  return [code ? `exit ${code}` : "", took].filter(Boolean).join(", ");
}

// Over the top line of a terminal scrolled up: the command that printed what is
// shown, and how it ended. A click goes to the line it was typed on.
export function CommandStrip({ above, onGo }: CommandStripProps) {
  const { command, code } = above;
  return (
    <button
      type="button"
      onClick={onGo}
      aria-label={`Scroll to ${command}`}
      className="absolute inset-x-0 top-0 z-10 flex h-7 items-center gap-2 border-b border-[var(--terminal-header-border)] bg-[var(--terminal-header)] pl-2 pr-3.5 text-left font-mono text-[11px] text-[var(--terminal-header-text)] transition-colors hover:text-[var(--terminal-tab-active)]"
    >
      <ArrowUpIcon />
      <span className="min-w-0 flex-1 truncate text-[var(--terminal-tab-active)]">{command}</span>
      <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
        <CommandMarkIcon mark={code === undefined ? "running" : code === 0 ? "passed" : "failed"} />
        {ending(above)}
      </span>
    </button>
  );
}
