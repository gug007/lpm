import { Wrench } from "lucide-react";
import type { RefObject } from "react";
import { NAV_UTILITY_IDS, type NavItemId } from "../sidebarNav";
import { ChevronRightIcon } from "./icons";
import { SidebarNavRow, type RowMenuAnchor, type SidebarNavEntry } from "./SidebarNavRow";
import { SidebarNavSubmenuRow } from "./SidebarNavSubmenuRow";

interface SidebarNavToolsRowProps {
  entries: SidebarNavEntry[];
  // The More menu the row sits in.
  menu: RefObject<HTMLElement | null>;
  // The row whose options menu is open, which keeps the panel up under it.
  menuOpenId?: NavItemId;
  onSelect: (entry: SidebarNavEntry) => void;
  onOpenMenu: (entry: SidebarNavEntry, anchor: RowMenuAnchor) => void;
}

const DIVIDER = <div className="my-1 h-px bg-[var(--border)]" />;

// The More menu's Tools row, holding the places visited now and then and, below
// a divider, Star on GitHub, in a panel beside it. Each keeps its own options,
// so it can still move to the sidebar.
export function SidebarNavToolsRow({ entries, menu, menuOpenId, onSelect, onOpenMenu }: SidebarNavToolsRowProps) {
  const holding = entries.some((entry) => entry.id === menuOpenId);
  const places = entries.filter((entry) => !NAV_UTILITY_IDS.includes(entry.id));
  const app = entries.filter((entry) => NAV_UTILITY_IDS.includes(entry.id));
  const row = (entry: SidebarNavEntry) => (
    <SidebarNavRow
      key={entry.id}
      entry={{ ...entry, agents: undefined, onSelect: () => onSelect(entry) }}
      menuOpen={entry.id === menuOpenId}
      onOpenMenu={(anchor) => onOpenMenu(entry, anchor)}
      inMenu
    />
  );

  return (
    <SidebarNavSubmenuRow
      entry={{
        label: "Tools",
        icon: <Wrench size={14} strokeWidth={2} />,
        active: entries.some((entry) => entry.active),
        onSelect: () => {},
        trailing: (
          <span className="flex text-[var(--text-muted)]">
            <ChevronRightIcon />
          </span>
        ),
      }}
      menu={menu}
      hold={holding}
      panel={
        <div className="min-w-[12rem] px-1">
          {places.map(row)}
          {places.length > 0 && app.length > 0 && DIVIDER}
          {app.map(row)}
        </div>
      }
    />
  );
}
