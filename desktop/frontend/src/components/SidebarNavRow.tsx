import type { ReactNode } from "react";
import { rowNameClass, type ProjectStatus } from "../agentStatus";
import type { SidebarAgentRow } from "../sidebarAgents";
import type { MenuSignal, NavItemId } from "../sidebarNav";
import { MoreVerticalIcon } from "./icons";
import { DONE_STYLE } from "./sidebarRowClass";
import { SidebarAgentChevron } from "./SidebarAgentChevron";
import { SidebarAgentRows } from "./SidebarAgentRows";
import { Tooltip } from "./ui/Tooltip";


/** The agents a nav row has going, listed under it the way a project row lists
 *  its own: the row that owns them decides what opens on a click. */
export interface SidebarNavAgents {
  /** The key the rows' statuses are filed under. */
  projectName: string;
  rows: SidebarAgentRow[];
  expanded: boolean;
  onToggle: () => void;
  activeTerminalId: string | null;
  onOpen: (agent: SidebarAgentRow) => void;
}

// One footer destination, rendered the same whether it sits in the sidebar or
// in the More menu — moving it between the two must not change how it reads.
export interface SidebarNavEntry {
  id: NavItemId;
  label: string;
  icon: ReactNode;
  active: boolean;
  // `trigger` is the row that was clicked, while it sits in the sidebar.
  onSelect: (trigger?: HTMLElement) => void;
  // Badges and counts that ride on the right of the row.
  trailing?: ReactNode;
  // The row's own popup is open over it, so its tooltip stays away.
  popupOpen?: boolean;
  // What the More menu shows for this row while it is folded inside it: a
  // signal for the dot on the button, and words for its tooltip.
  menuSignal?: MenuSignal;
  menuHints?: string[];
  description?: string;
  // Shown instead of the description while the row sits in the sidebar: a card
  // with buttons of its own, which the pointer can move onto.
  hoverCard?: ReactNode;
  // Only in the More menu: a panel that opens beside the row on hover, in place
  // of what the row opens when clicked in the sidebar.
  submenu?: ReactNode;
  // What the row's agents are doing, worn by the label the way a project row's
  // name wears it: amber while one waits on you, and a shimmer while one works
  // with its rows folded away.
  status?: ProjectStatus;
  // Only in the sidebar: the menu has no room for a list under a row.
  agents?: SidebarNavAgents;
}

export interface RowMenuAnchor {
  x: number;
  y: number;
}

interface SidebarNavRowProps {
  entry: Omit<SidebarNavEntry, "id">;
  // This row's options menu is the one currently open.
  menuOpen?: boolean;
  // Without it the row has no options: it stands for no one item to move.
  onOpenMenu?: (anchor: RowMenuAnchor) => void;
  // In the More menu, which sizes itself to its rows: a row whose padding grew
  // on hover would widen the whole menu under the pointer.
  inMenu?: boolean;
}

export function SidebarNavRow({ entry, menuOpen = false, onOpenMenu, inMenu = false }: SidebarNavRowProps) {
  const { status, agents } = entry;
  const canExpand = agents !== undefined && agents.rows.length > 0;
  const isExpanded = canExpand && agents.expanded;
  // `group-hover:pr-9` slides the trailing badges clear of the options button
  // rather than letting it cover them; the button only shows on hover, so the
  // row is never padded for something the user cannot see. A chevron parks at
  // the row's end all the time and steps aside for that button on hover.
  const trailingPad = canExpand
    ? "pr-8 group-hover:pr-14"
    : !onOpenMenu
      ? ""
      : inMenu && entry.trailing
        ? "pr-9"
        : "group-hover:pr-9";
  const nameClass = status ? rowNameClass(status, isExpanded) : null;
  const label = nameClass ? <span className={nameClass}>{entry.label}</span> : entry.label;

  const row = (
    <div className="group relative flex w-full items-center">
      <button
        type="button"
        onClick={(e) => entry.onSelect(e.currentTarget)}
        onContextMenu={(e) => {
          e.preventDefault();
          onOpenMenu?.({ x: e.clientX, y: e.clientY });
        }}
        className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${trailingPad} ${
          entry.active
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        }`}
      >
        <span className="shrink-0">{entry.icon}</span>
        <span className="truncate" style={status?.isDone ? DONE_STYLE : undefined}>
          {label}
        </span>
        {entry.trailing && (
          <span className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap pl-2">
            {entry.trailing}
          </span>
        )}
      </button>
      {canExpand && (
        <span
          className={`absolute top-1/2 -translate-y-1/2 transition-[right] ${
            menuOpen ? "right-9" : "right-2 group-hover:right-9"
          }`}
        >
          <SidebarAgentChevron expanded={isExpanded} label={entry.label} onToggle={agents.onToggle} />
        </span>
      )}
      {onOpenMenu && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            // useOutsideClick's mousedown already closed the menu — skip the reopen so the second click toggles off.
            if (menuOpen) return;
            // Beside the row rather than below it: the footer is already at the
            // bottom edge, so a menu dropped downwards would only fold back over
            // the rows the user is rearranging.
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenMenu({ x: rect.right + 4, y: rect.top });
          }}
          className={`absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] transition-opacity hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:opacity-100 ${
            menuOpen
              ? "opacity-100"
              : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100"
          }`}
          title="Move this row, or reset the layout"
          aria-label={`More options for ${entry.label}`}
        >
          <MoreVerticalIcon />
        </button>
      )}
    </div>
  );

  const card = inMenu ? undefined : entry.hoverCard;
  const tip = card ?? entry.description;
  const withTooltip = tip ? (
    <Tooltip
      content={tip}
      side="right"
      wide
      delay={500}
      interactive={card !== undefined}
      disabled={menuOpen || entry.popupOpen}
      triggerClassName="flex w-full"
    >
      {row}
    </Tooltip>
  ) : (
    row
  );

  if (!isExpanded) return withTooltip;
  return (
    <>
      {withTooltip}
      <SidebarAgentRows
        projectName={agents.projectName}
        label={entry.label}
        agents={agents.rows}
        underNav
        activeTerminalId={agents.activeTerminalId}
        onOpenAgent={(_project, agent) => agents.onOpen(agent)}
      />
    </>
  );
}
