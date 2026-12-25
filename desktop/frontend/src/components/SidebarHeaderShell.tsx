import type { ReactNode } from "react";
import { ChevronRightIcon, MoreVerticalIcon } from "./icons";
import type { EdgeAgents } from "../sidebarAgentEdges";

/** The 16px slot that leads every container header, sized once so a folder, a
 *  paired machine and the drag overlay all reserve the same square — and so the
 *  tree connector, which is measured to its centre, stays put. The glyph carries
 *  its own colour; nothing is filled behind it. */
export const HEADER_PLATE_CLASS =
  "flex h-4 w-4 shrink-0 items-center justify-center [&_svg]:h-[11px] [&_svg]:w-[11px]";

const NEUTRAL_PLATE_CLASS = "text-[var(--text-secondary)]";

export interface HeaderLine2Action {
  label: string;
  /** Says more than the label does, for a screen reader. */
  description?: string;
  /** `accent` for something to do, `strong` for bringing something back,
   *  `muted` for stopping something. */
  tone: "accent" | "strong" | "muted";
  onClick: () => void;
}

const LINE2_ACTION_TONE = {
  accent: "text-[var(--accent-green-text)]",
  strong: "text-[var(--text-primary)]",
  muted: "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
};

interface SidebarHeaderShellProps {
  /** The identity glyph in the plate: a folder, a laptop, a server. */
  glyph: ReactNode;
  /** Tint for the plate, when it carries a signal of its own. */
  plateClass?: string;
  /** Whether the chevron holds the plate at rest instead of only under the
   *  cursor — true where the disclosure is the only thing the plate has to say. */
  chevronAtRest?: boolean;
  expanded: boolean;
  line1: ReactNode;
  /** The second line, which costs 16px and so only renders when the header has
   *  something to say that its rows are not already saying. */
  line2?: ReactNode;
  /** A button that reads as the tail of line 2. */
  line2Action?: HeaderLine2Action;
  /** Parks at the row's edge, and only while line 2 is silent — the line says
   *  it better than a numeral does. Steps aside for the ⋮ under the cursor,
   *  the way a peer row's trailing mark does. */
  trailing?: ReactNode;
  /** The agents the header folds away, for the line at the end of the list. */
  edgeAgents?: EdgeAgents;
  active: boolean;
  isContextTarget: boolean;
  showMore: boolean;
  moreLabel: string;
  onToggle: () => void;
  onMore: (x: number, y: number) => void;
  /** `FOLDS_ATTR`'s value: the projects the header folds away. */
  folds?: string;
}

export function SidebarHeaderShell({
  glyph,
  plateClass,
  chevronAtRest,
  expanded,
  line1,
  line2,
  line2Action,
  trailing,
  edgeAgents,
  active,
  isContextTarget,
  showMore,
  moreLabel,
  onToggle,
  onMore,
  folds,
}: SidebarHeaderShellProps) {
  const twoLine = Boolean(line2);
  return (
    // The name repeats on the button: hover has to cover the ⋮, which cannot
    // live inside a button, while focus-visible only ever lands on the button.
    <div className="group/hdr relative" data-edge-agent={edgeAgents}>
      <button
        type="button"
        data-folds={folds}
        onClick={onToggle}
        onContextMenu={(e) => {
          e.preventDefault();
          onMore(e.clientX, e.clientY);
        }}
        aria-expanded={expanded}
        // The plate's glyph swap is the only focus cue the shell would otherwise
        // have, and an expanded folder holds the chevron at rest — so keyboard
        // focus needs a mark of its own.
        className={`group/hdr flex w-full select-none gap-2 rounded-md px-2 text-left outline-none transition-colors focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent-cyan)]/60 ${
          // One line stands 36px, the height `py-2` gives a project row, so a
          // header keeps the same rhythm as the rows around and under it.
          twoLine ? "items-start py-1" : "h-9 items-center"
        } ${active ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)] data-[linked]:bg-[var(--bg-hover)]"} ${
          isContextTarget ? "ring-1 ring-inset ring-[var(--accent-cyan)]/60" : ""
        }`}
      >
        <span
          className={`relative ${HEADER_PLATE_CLASS} ${plateClass ?? NEUTRAL_PLATE_CLASS} ${
            twoLine ? "mt-[3px]" : ""
          }`}
        >
          <span
            className={`absolute inset-0 flex items-center justify-center transition-opacity duration-100 ${
              chevronAtRest
                ? "opacity-0"
                : "group-hover/hdr:opacity-0 group-focus-visible/hdr:opacity-0"
            }`}
          >
            {glyph}
          </span>
          <span
            // Both properties: the arrow fades in and sweeps round, and naming
            // only `opacity` would drop the rotation to a single frame.
            className={`absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-150 ${
              expanded ? "rotate-90" : ""
            } ${
              chevronAtRest
                ? ""
                : "opacity-0 group-hover/hdr:opacity-100 group-focus-visible/hdr:opacity-100"
            }`}
          >
            <ChevronRightIcon />
          </span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          {/* The ⋮ reserve lives here rather than on the button, so line 2 gets
              the full width. */}
          <span className="flex min-w-0 items-baseline pr-7">{line1}</span>
          {line2 && (
            <span className="mt-px flex min-w-0 gap-1 text-[10px] leading-[13px] text-[var(--text-muted)]">
              <span className="min-w-0 truncate">{line2}</span>
              {line2Action && <span className="invisible shrink-0 font-medium">{line2Action.label}</span>}
            </span>
          )}
        </span>
        {!twoLine && trailing && (
          <span
            // The name's line metrics, so this box's strut is the name's and
            // the smaller digits inside stand on the same baseline — a box
            // centred on its own puts them a couple of pixels adrift.
            className={`absolute top-1/2 -translate-y-1/2 text-[13px] leading-5 transition-[right] ${
              isContextTarget ? "right-9" : "right-2 group-hover/hdr:right-9"
            }`}
          >
            {trailing}
          </span>
        )}
      </button>
      {twoLine && line2Action && (
        // Line 2 laid out again over itself with only the action live: no
        // button can sit inside the header's own, so the copy in there holds
        // its place. Pinned to that line's box — the plate column and line 1
        // above it. The line gives way before the button does.
        <span className="pointer-events-none absolute left-8 right-2 top-[25px] flex gap-1 text-[10px] leading-[13px]">
          <span className="invisible min-w-0 truncate">{line2}</span>
          <button
            type="button"
            aria-label={line2Action.description}
            onClick={(e) => {
              e.stopPropagation();
              line2Action.onClick();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className={`pointer-events-auto shrink-0 rounded-sm font-medium outline-none hover:underline focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60 ${LINE2_ACTION_TONE[line2Action.tone]}`}
          >
            {line2Action.label}
          </button>
        </span>
      )}
      {showMore && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (isContextTarget) return;
            const rect = e.currentTarget.getBoundingClientRect();
            onMore(rect.left, rect.bottom + 4);
          }}
          // The drag listeners sit on the whole row.
          onPointerDown={(e) => e.stopPropagation()}
          // Centred on the header while it is one line; on line 1's centre —
          // 2px down, not the box's middle — once a second line is under it.
          className={`absolute right-1 flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] transition-opacity hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
            twoLine ? "top-[2px]" : "top-1/2 -translate-y-1/2"
          } ${
            isContextTarget
              ? "opacity-100"
              : "pointer-events-none opacity-0 group-hover/hdr:pointer-events-auto group-hover/hdr:opacity-100"
          }`}
          title={moreLabel}
          aria-label={moreLabel}
        >
          <MoreVerticalIcon />
        </button>
      )}
    </div>
  );
}
