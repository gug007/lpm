import { Fragment, type MouseEvent } from "react";
import { StateGlyph } from "../StateGlyph";
import { StartMenuRowActions } from "./StartMenuRowActions";

interface StartMenuProfileRowProps {
  name: string;
  services: string[];
  running?: boolean;
  lastUsed?: boolean;
  onPick: () => void;
  onStop: () => void;
  onClose: () => void;
  /** Absent for a choice that isn't a profile of the project's own. */
  onEdit?: () => void;
  onContextMenu?: (e: MouseEvent) => void;
}

// A profile that is up has nothing left to start: its row only puts the menu
// away, and its square stops it.
export function StartMenuProfileRow({
  name,
  services,
  running,
  lastUsed,
  onPick,
  onStop,
  onClose,
  onEdit,
  onContextMenu,
}: StartMenuProfileRowProps) {
  return (
    <div
      className={`group relative flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)] has-focus-visible:bg-[var(--bg-hover)] ${
        running ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
      }`}
      onContextMenu={onContextMenu}
    >
      <button onClick={running ? onClose : onPick} className="flex min-w-0 flex-1 items-start gap-2.5 text-left">
        <span className="mt-[6px] flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          {running ? <StateGlyph state="running" size="sm" /> : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className={`truncate text-[13px] ${running ? "font-medium" : ""}`}>{name}</span>
            {lastUsed && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Last used</span>}
          </span>
          <span className="text-[11px] leading-relaxed text-[var(--text-muted)] font-mono">
            {services.map((service, i) => (
              <Fragment key={i}>
                {i > 0 && " "}
                {/* Whole names move to the next line; the dot stays with the one before it. */}
                <span className="inline-block max-w-full break-words">
                  {i < services.length - 1 ? `${service} ·` : service}
                </span>
              </Fragment>
            ))}
          </span>
        </span>
      </button>
      <StartMenuRowActions onEdit={onEdit} onToggle={running ? onStop : onPick} running={running} alignTop />
    </div>
  );
}
