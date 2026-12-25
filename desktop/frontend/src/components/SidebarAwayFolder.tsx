import { FolderIcon } from "./icons";
import { SidebarHeaderShell } from "./SidebarHeaderShell";

interface SidebarAwayFolderProps {
  name: string;
  collapsed: boolean;
  // Folded over the project on screen, whose row is out of sight.
  holdsSelection: boolean;
  onToggle: () => void;
}

const noMenu = () => {};

// A folder of a computer that is away. It folds, and nothing else: its menu
// changes that computer's own layout.
export function SidebarAwayFolder({ name, collapsed, holdsSelection, onToggle }: SidebarAwayFolderProps) {
  return (
    <SidebarHeaderShell
      glyph={<FolderIcon />}
      plateClass="text-[var(--text-muted)]"
      chevronAtRest={!collapsed}
      expanded={!collapsed}
      line1={
        <span
          title={name}
          className={`min-w-0 truncate text-[13px] font-medium leading-5 ${
            holdsSelection ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"
          }`}
        >
          {name}
        </span>
      }
      active={holdsSelection}
      isContextTarget={false}
      showMore={false}
      moreLabel=""
      onToggle={onToggle}
      onMore={noMenu}
    />
  );
}
