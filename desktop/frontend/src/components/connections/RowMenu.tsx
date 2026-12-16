import { useState } from "react";
import { MoreVerticalIcon } from "../icons";
import { RowMenuPanel } from "./RowMenuPanel";

export interface RowMenuItem {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
}

// The row actions that shouldn't sit inline: they're rare, or destructive, and
// spelled out next to an on/off switch they read as equally routine as it.
export function RowMenu({ items, ariaLabel }: { items: RowMenuItem[]; ariaLabel: string }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={anchor !== null}
        title={ariaLabel}
        // Without this the shell's outside-click (a mousedown) closes the menu
        // before the click lands, and the click would reopen what it meant to shut.
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
          anchor ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
        }`}
      >
        <MoreVerticalIcon />
      </button>
      {anchor && <RowMenuPanel anchor={anchor} items={items} onClose={() => setAnchor(null)} />}
    </>
  );
}
