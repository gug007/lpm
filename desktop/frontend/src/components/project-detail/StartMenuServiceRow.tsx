import type { MouseEvent } from "react";
import type { ServiceMenuState, StateTone } from "../../serviceMenuState";
import type { ServiceInfo } from "../../types";
import { StateGlyph } from "../StateGlyph";
import { StartMenuRowActions } from "./StartMenuRowActions";

interface StartMenuServiceRowProps {
  service: ServiceInfo;
  /** How it is doing; null for one that hasn't been started. */
  state: ServiceMenuState | null;
  /** Starts it, stops it, or runs an ended one again. */
  onToggle: () => void;
  onShow: () => void;
  onEdit: () => void;
  onContextMenu?: (e: MouseEvent, service: ServiceInfo) => void;
}

const TONE: Record<StateTone, string> = {
  muted: "text-[var(--text-muted)]",
  amber: "text-[var(--accent-amber-text)]",
  red: "text-[var(--accent-red-text)]",
};

// A click never stops a service: on one that is up it opens its output, and
// the square at the row's end stops it.
export function StartMenuServiceRow({ service, state, onToggle, onShow, onEdit, onContextMenu }: StartMenuServiceRowProps) {
  const badge = service.port > 0 ? `:${service.port}` : undefined;
  const live = !!state?.live;
  return (
    <div
      className={`group relative flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)] has-focus-visible:bg-[var(--bg-hover)] ${
        live ? "text-[var(--text-primary)] font-medium" : "text-[var(--text-secondary)]"
      }`}
      onContextMenu={onContextMenu ? (e) => onContextMenu(e, service) : undefined}
    >
      <button onClick={live ? onShow : onToggle} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          {state && <StateGlyph state={state.glyph} size="sm" title={state.title} />}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono" title={service.name}>
          {service.name}
        </span>
        {state?.text && (
          <span
            title={state.title}
            className={`max-w-[9rem] shrink-0 truncate text-[11px] font-normal ${TONE[state.tone]} ${
              live ? "group-hover:hidden group-has-focus-visible:hidden" : ""
            }`}
          >
            {state.text}
          </span>
        )}
        {live && (
          <span className="hidden shrink-0 text-[11px] group-hover:inline group-has-focus-visible:inline">Show output</span>
        )}
        {badge && <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">{badge}</span>}
      </button>
      <StartMenuRowActions onEdit={onEdit} onToggle={onToggle} running={live} restart={!!state && !live} />
    </div>
  );
}
