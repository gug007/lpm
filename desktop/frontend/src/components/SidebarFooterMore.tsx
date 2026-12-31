import { useState } from "react";
import { useCloseOnLeave } from "../hooks/useCloseOnLeave";
import { useEventListener } from "../hooks/useEventListener";
import { useOutsideClick } from "../hooks/useOutsideClick";
import { NAV_TOOLS_IDS, strongestSignal, type NavItemId } from "../sidebarNav";
import { MoreHorizontalIcon, UndoIcon } from "./icons";
import { MenuSignalDot } from "./MenuSignalDot";
import { SidebarNavRowMenu } from "./SidebarNavRowMenu";
import { SidebarNavRow, type RowMenuAnchor, type SidebarNavEntry } from "./SidebarNavRow";
import { SidebarNavSubmenuRow } from "./SidebarNavSubmenuRow";
import { SidebarNavToolsRow } from "./SidebarNavToolsRow";
import { SidebarUpdateCheckRow } from "./SidebarUpdateCheckRow";
import { MENU_PANEL_CLASS } from "./ui/ContextMenuShell";

interface SidebarFooterMoreProps {
  entries: SidebarNavEntry[];
  isDefault: boolean;
  onMove: (id: NavItemId) => void;
  onReset: () => void;
  onUpdate: () => void;
}

interface RowMenu {
  entry: SidebarNavEntry;
  x: number;
  y: number;
}

export function SidebarFooterMore({ entries, isDefault, onMove, onReset, onUpdate }: SidebarFooterMoreProps) {
  const [open, setOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState<RowMenu | null>(null);
  // The row menu renders inside this boundary, so opening one is not an outside
  // click; Escape has to be handed to it rather than closing everything at once.
  const ref = useOutsideClick<HTMLDivElement>(() => {
    setRowMenu(null);
    setOpen(false);
  }, open);
  useEventListener("keydown", (e) => {
    if (e.key === "Escape") setOpen(false);
  }, document, open && rowMenu === null);

  const close = () => {
    setRowMenu(null);
    setOpen(false);
  };
  useCloseOnLeave(close);

  const anyActive = entries.some((entry) => entry.active);
  // The collapsed button speaks for the rows folded inside it.
  const signal = strongestSignal(entries.map((entry) => entry.menuSignal));
  const hints = entries.flatMap((entry) => entry.menuHints ?? []);
  const tools = entries.filter((entry) => NAV_TOOLS_IDS.includes(entry.id));
  const rows = entries.filter((entry) => !NAV_TOOLS_IDS.includes(entry.id));
  const pick = (entry: SidebarNavEntry) => {
    close();
    entry.onSelect();
  };
  const openRowMenu = (entry: SidebarNavEntry, anchor: RowMenuAnchor) => setRowMenu({ entry, ...anchor });

  const itemRow = (entry: SidebarNavEntry) =>
    entry.submenu ? (
      <SidebarNavSubmenuRow
        entry={{ ...entry, agents: undefined }}
        panel={entry.submenu}
        menu={ref}
        menuOpen={rowMenu?.entry.id === entry.id}
        onOpenMenu={(anchor) => openRowMenu(entry, anchor)}
      />
    ) : (
      <SidebarNavRow
        entry={{ ...entry, agents: undefined, onSelect: () => pick(entry) }}
        menuOpen={rowMenu?.entry.id === entry.id}
        onOpenMenu={(anchor) => openRowMenu(entry, anchor)}
        inMenu
      />
    );

  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <button
        onClick={() => (open ? close() : setOpen(true))}
        className={`flex w-full items-center overflow-hidden rounded-md px-3 py-2 text-sm transition-colors ${
          open || anyActive
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        }`}
        title={hints.length > 0 ? `More — ${hints.join(", ")}` : "Automations, usage, and more views"}
        aria-label="More"
        aria-expanded={open}
      >
        <span className="relative flex shrink-0">
          <MoreHorizontalIcon />
          {signal && <MenuSignalDot signal={signal} />}
        </span>
        {/* Too narrow for the label, it wraps whole onto a second line that is
            cut off, rather than showing half a word. The empty first item holds
            the first line open. */}
        <span className="flex h-5 min-w-0 flex-wrap overflow-hidden">
          <span className="h-5" />
          <span className="pl-2">More</span>
        </span>
      </button>
      {open && (
        <div className={`absolute bottom-full left-0 z-[80] mb-1.5 w-max min-w-[max(100%,12rem)] px-1 ${MENU_PANEL_CLASS}`}>
          {rows.map((entry) => (
            <div key={entry.id}>{itemRow(entry)}</div>
          ))}
          {tools.length > 0 && (
            <SidebarNavToolsRow
              entries={tools}
              menu={ref}
              menuOpenId={rowMenu?.entry.id}
              onSelect={pick}
              onOpenMenu={openRowMenu}
            />
          )}
          {!isDefault && (
            <>
              <div className="my-1 h-px bg-[var(--border)]" />
              <button
                onClick={() => {
                  close();
                  onReset();
                }}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                title="Put every row back where it started"
              >
                <span className="shrink-0">
                  <UndoIcon />
                </span>
                Reset to default
              </button>
            </>
          )}
          <SidebarUpdateCheckRow
            divider={isDefault}
            onUpdate={() => {
              close();
              onUpdate();
            }}
          />
        </div>
      )}
      {rowMenu && (
        <SidebarNavRowMenu
          x={rowMenu.x}
          y={rowMenu.y}
          label={rowMenu.entry.label}
          inSidebar={false}
          isDefault={isDefault}
          onMove={() => onMove(rowMenu.entry.id)}
          onReset={onReset}
          onClose={() => setRowMenu(null)}
        />
      )}
    </div>
  );
}
