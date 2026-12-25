import { ChevronRightIcon } from "./icons";
import { ROW_BASE_CLASS, ROW_INDENT_CLASS } from "./sidebarRowClass";

interface SidebarAwayRowProps {
  id: string;
  name: string;
  // The computer it lives on, which isn't answering.
  machine: string;
  indented: boolean;
  selected: boolean;
  // A project with copies: folds them away, as its own row does.
  deck?: { label: string; collapsed: boolean; onToggle: () => void };
  onSelect: () => void;
}

// A project of a computer that is away, as it was listed last. It only opens,
// onto the page that brings the computer back: no state, agents or menu, since
// nothing about it is known or can be done from here.
export function SidebarAwayRow({ id, name, machine, indented, selected, deck, onSelect }: SidebarAwayRowProps) {
  return (
    <div className="group relative">
      <button
        type="button"
        id={id}
        onClick={onSelect}
        title={`${name} is on ${machine}, which isn't connected`}
        className={`${ROW_BASE_CLASS} ${indented ? ROW_INDENT_CLASS : ""} focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent-cyan)]/60 ${
          selected
            ? "bg-[var(--bg-active)] text-[var(--text-secondary)]"
            : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]"
        }`}
      >
        <span
          className={`flex h-5 shrink-0 items-center ${deck ? "transition-opacity duration-100 group-hover:opacity-0" : ""}`}
        >
          <span aria-hidden className="h-2 w-2 rounded-full border border-[var(--text-muted)] opacity-60" />
        </span>
        <span className="truncate">{name}</span>
        <span className="sr-only">, not connected</span>
      </button>
      {deck && (
        <button
          type="button"
          onClick={deck.onToggle}
          aria-expanded={!deck.collapsed}
          aria-label={deck.label}
          className={`absolute top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100 ${
            indented ? "left-[21px]" : "left-[6px]"
          }`}
        >
          <span
            className={`transition-transform duration-150 [&_svg]:h-3 [&_svg]:w-3 ${deck.collapsed ? "" : "rotate-90"}`}
          >
            <ChevronRightIcon />
          </span>
        </button>
      )}
    </div>
  );
}
