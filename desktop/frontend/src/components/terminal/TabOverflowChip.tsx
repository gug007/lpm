import { useState, type ReactNode } from "react";
import type { PaneAgentStatus } from "../../hooks/usePaneStatus";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons";
import { StateGlyph } from "../StateGlyph";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { stripAttention } from "./stripAttention";
import { TabStateMark } from "./TabStateMark";

export interface StripEntry {
  key: string;
  label: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  // A service that ended with a failure and stays down.
  crashed?: boolean;
  // What the tab's agent is doing.
  agent?: PaneAgentStatus;
}

interface TabOverflowChipProps {
  side: "left" | "right";
  // The tabs past this edge, in strip order.
  entries: StripEntry[];
  // How far in the left edge is, past the tabs held in place there.
  inset?: number;
  onSelect: (key: string) => void;
}

// Sits over a tab strip's edge while tabs are scrolled past it: how many, and
// a list of them to jump to. Covers the edge so no tab shows cut in half.
export function TabOverflowChip({ side, entries, inset = 0, onSelect }: TabOverflowChipProps) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  if (entries.length === 0) return null;
  const left = side === "left";
  const count = entries.length;
  const attention = stripAttention(entries);
  return (
    <div
      style={left ? { left: inset } : undefined}
      className={`absolute inset-y-0 z-20 flex items-center from-[var(--terminal-header)] to-transparent [--tw-gradient-from-position:calc(100%-1rem)] ${
        left ? "bg-gradient-to-r pr-4" : "right-0 bg-gradient-to-l pl-4"
      }`}
    >
      <button
        type="button"
        // Its own click toggles the list, so the list's outside-click close
        // mustn't see it first and reopen it.
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setMenu(menu ? null : { x: left ? box.left : box.right, y: box.bottom + 4 });
        }}
        aria-label={`${count} more ${count === 1 ? "tab" : "tabs"} to the ${side}${attention ? `, ${attention.text}` : ""}`}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        className={`flex h-6 shrink-0 items-center gap-0.5 rounded-md bg-[var(--terminal-header-hover)] px-1.5 font-mono text-[11px] font-medium tabular-nums text-[var(--terminal-header-text)] transition-colors hover:bg-[var(--terminal-header-active)] hover:text-[var(--terminal-tab-active)] [&_svg]:h-3 [&_svg]:w-3 ${
          menu ? "bg-[var(--terminal-header-active)] text-[var(--terminal-tab-active)]" : ""
        }`}
      >
        {left && <ChevronLeftIcon />}
        {attention?.mark === "crashed" ? (
          <StateGlyph state="crashed" size="sm" title={attention.text} className="mx-0.5" />
        ) : (
          attention && (
            <span title={attention.text} className="terminal-accents mx-0.5 flex">
              <TabStateMark state={attention.mark} />
            </span>
          )
        )}
        {count}
        {!left && <ChevronRightIcon />}
      </button>
      {menu && (
        <ContextMenuShell x={menu.x} y={menu.y} align={left ? "start" : "end"} onClose={() => setMenu(null)}>
          {entries.map((entry) => (
            <ContextMenuItem
              key={entry.key}
              label={entry.label}
              icon={entry.icon}
              trailing={entry.trailing}
              onClick={() => {
                setMenu(null);
                onSelect(entry.key);
              }}
            />
          ))}
        </ContextMenuShell>
      )}
    </div>
  );
}
