import type { MouseEvent } from "react";
import { serviceCrashed, serviceExitShort, serviceExitText } from "../../serviceExit";
import type { ServiceInfo } from "../../types";
import { StateGlyph } from "../StateGlyph";
import { StartMenuRowActions } from "./StartMenuRowActions";

interface StartMenuServiceRowProps {
  service: ServiceInfo;
  running?: boolean;
  // The service as it was started, once its command ended.
  ended?: ServiceInfo;
  onClick: () => void;
  onEdit: () => void;
  onContextMenu?: (e: MouseEvent, service: ServiceInfo) => void;
}

export function StartMenuServiceRow({
  service,
  running,
  ended,
  onClick,
  onEdit,
  onContextMenu,
}: StartMenuServiceRowProps) {
  const badge = service.port > 0 ? `:${service.port}` : undefined;
  const restarting = !!ended?.restarting;
  const crashed = !!ended && !restarting && serviceCrashed(ended);
  return (
    <div
      className={`group relative flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)] has-focus-visible:bg-[var(--bg-hover)] ${
        running ? "text-[var(--text-primary)] font-medium" : "text-[var(--text-secondary)]"
      }`}
      onContextMenu={onContextMenu ? (e) => onContextMenu(e, service) : undefined}
    >
      <button onClick={onClick} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          {running ? (
            <StateGlyph state="running" size="sm" />
          ) : restarting ? (
            <StateGlyph state="starting" size="sm" />
          ) : crashed ? (
            <StateGlyph state="crashed" size="sm" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono" title={service.name}>
          {service.name}
        </span>
        {ended && (
          <span
            title={`${service.name} ${serviceExitText(ended)}`}
            className={`shrink-0 text-[11px] ${
              crashed
                ? "text-[var(--accent-red-text)]"
                : restarting
                  ? "text-[var(--accent-amber-text)]"
                  : "text-[var(--text-muted)]"
            }`}
          >
            {restarting ? "starting again" : serviceExitShort(ended)}
          </span>
        )}
        {badge && <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">{badge}</span>}
      </button>
      <StartMenuRowActions onEdit={onEdit} onToggle={onClick} running={running} restart={!!ended} />
    </div>
  );
}
