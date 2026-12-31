import type { SimulatorApp } from "../../diskApi";
import { formatDisk } from "../../formatDisk";

const PICTURE = "h-3.5 w-3.5 shrink-0 rounded-[4px]";

/** One app in a simulator, with the space it takes with its data. */
export function DiskSimulatorApp({ app: { name, bytes, icon, project } }: { app: SimulatorApp }) {
  const note = project ? `Built by ${project}` : "With its data";
  return (
    <li className="flex min-h-7 items-center gap-3 pl-[26px]">
      <span className="@container min-w-0 flex-1">
        <span className="flex items-center gap-3">
          <span className="flex min-w-0 flex-1 items-center gap-2 text-[var(--text-primary)]">
            {icon ? (
              <img src={icon} alt="" className={PICTURE} />
            ) : (
              <span aria-hidden className={`${PICTURE} bg-[var(--text-muted)]/40`} />
            )}
            <span className="min-w-0 truncate" title={name}>
              {name}
            </span>
          </span>
          <span className="hidden min-w-0 flex-1 truncate @xs:block" title={note}>
            {note}
          </span>
        </span>
      </span>
      <span aria-hidden className="w-5 shrink-0" />
      <span className="w-16 shrink-0 text-right tabular-nums">{formatDisk(bytes)}</span>
      <span aria-hidden className="w-7 shrink-0" />
    </li>
  );
}
