import type { StarterLayout } from "../../starterLayouts";
import { LayoutThumb } from "./LayoutThumb";

export function StarterLayoutTile({ layout, onOpen }: { layout: StarterLayout; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title={layout.description}
      className="flex w-[90px] flex-col items-center gap-1.5 rounded-lg p-1 text-[11px] text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:bg-[var(--bg-hover)] focus-visible:text-[var(--text-primary)]"
    >
      <LayoutThumb node={layout.root} large />
      <span className="whitespace-nowrap">{layout.name}</span>
    </button>
  );
}
