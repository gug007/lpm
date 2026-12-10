import { chordLabel } from "../../keys";
import type { PaletteItem } from "../../palette/types";
import { Kbd } from "../ui/Kbd";

function Hint({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <Kbd>{keys}</Kbd>
      {label}
    </span>
  );
}

export function PaletteFooter({ current }: { current: PaletteItem | undefined }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--border)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
      <Hint keys="↑↓" label="move" />
      {current && <Hint keys={chordLabel({ key: "Enter" })} label={current.open.label.toLowerCase()} />}
      {current?.alt && (
        <Hint keys={chordLabel({ key: "Enter", meta: true })} label={current.alt.label.toLowerCase()} />
      )}
      <Hint keys={chordLabel({ key: "Tab" })} label="next list" />
      <span className="ml-auto">
        <Hint keys={chordLabel({ key: "Escape" })} label="close" />
      </span>
    </div>
  );
}
