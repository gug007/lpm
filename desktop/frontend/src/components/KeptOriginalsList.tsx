import type { SparedChoice } from "../hooks/useSpared";
import { middleTruncate } from "../middleTruncate";
import { stripMarker } from "../peer/markers";
import type { ProjectInfo } from "../types";
import { RemovalTick } from "./RemovalTick";

interface KeptOriginalsListProps {
  originals: ProjectInfo[];
  labelOf: (project: ProjectInfo) => string;
  // Absent where all of them go.
  choice?: SparedChoice;
}

// The projects a removal takes out of lpm, whose folders stay on disk.
export function KeptOriginalsList({ originals, labelOf, choice }: KeptOriginalsListProps) {
  return (
    <section className="mt-3 rounded-lg border border-[var(--border)]">
      <h4 className="px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
        Removed from lpm · folder kept
      </h4>
      <ul className="max-h-36 overflow-y-auto pb-1">
        {originals.map((p) => {
          const root = stripMarker(p.root);
          const stays = choice?.spared.has(p.name) ?? false;
          return (
            <li key={p.name}>
              <label className={`flex items-center gap-2 px-3 py-1.5 ${choice ? "cursor-pointer" : ""}`}>
                {choice && (
                  <RemovalTick label={labelOf(p)} checked={!stays} onToggle={() => choice.toggle(p)} />
                )}
                <span
                  className={`min-w-0 flex-1 truncate text-[13px] ${stays ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]"}`}
                >
                  {labelOf(p)}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]" title={root}>
                  {stays ? "stays" : middleTruncate(root, 32)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
