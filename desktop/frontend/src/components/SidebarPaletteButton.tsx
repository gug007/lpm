import { Search } from "lucide-react";
import { chordLabel } from "../keys";
import { usePalette } from "../store/palette";

/** The Projects header's way into the ⌘K palette. */
export function SidebarPaletteButton() {
  const show = usePalette((s) => s.show);
  const label = `Find anything (${chordLabel({ key: "k", meta: true })})`;
  return (
    <button
      type="button"
      onClick={() => show()}
      aria-label={label}
      title={label}
      className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      <Search size={13} strokeWidth={2} />
    </button>
  );
}
