import type { DoneCommand } from "../workHistory";
import { CheckIcon, XIcon } from "./icons";
import { clock } from "./mediaPreview";

// A command that finished. It opens its output while that is kept.
export function WorkSharingDoneRow({
  done,
  computer,
  shown,
  onShow,
}: {
  done: DoneCommand;
  computer: string;
  shown: boolean;
  onShow: () => void;
}) {
  const failed = done.code !== 0;
  const how = failed ? `Failed with code ${done.code}` : "Done";
  return (
    <button
      type="button"
      disabled={!done.output}
      title={`${done.command}\n${how} on ${computer}`}
      aria-label={`${how}: ${done.command}`}
      aria-expanded={done.output ? shown : undefined}
      onClick={onShow}
      className={`-mx-1.5 flex min-h-[22px] items-center gap-2 rounded-md px-1.5 text-left text-[11px] ${
        shown ? "bg-[var(--bg-hover)]" : ""
      } enabled:hover:bg-[var(--bg-hover)]`}
    >
      <span
        className={`shrink-0 [&_svg]:h-3 [&_svg]:w-3 [&_svg]:stroke-[2.4] ${
          failed ? "text-[var(--accent-red-text)]" : "text-[var(--accent-green-text)]"
        }`}
      >
        {failed ? <XIcon /> : <CheckIcon />}
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-[var(--text-primary)]">{done.command}</span>
      <span className="max-w-[110px] shrink-0 truncate text-[var(--text-muted)]">{computer}</span>
      <span className="min-w-[34px] shrink-0 text-right tabular-nums text-[var(--text-secondary)]">
        {clock(done.ranMs / 1000)}
      </span>
    </button>
  );
}
