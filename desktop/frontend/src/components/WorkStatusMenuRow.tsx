import type { CSSProperties } from "react";
import { Keyboard } from "lucide-react";
import { CheckIcon, PencilIcon, XIcon } from "./icons";
import { WorkStatusEmoji } from "./WorkStatusEmoji";

interface WorkStatusMenuRowProps {
  label: string;
  emoji: string;
  current: boolean;
  // Applying it opens the line dialog first; the row says so in a word.
  asks: boolean;
  onPick: () => void;
  // Present on the statuses the user may change; the built-in three have none.
  actions?: { onEdit: () => void; onRemove: () => void };
  // The keys that set it, as the menu shows them.
  shortcut?: string;
  // Set while the row listens for new keys: what it says meanwhile.
  recording?: string;
  onRecord: () => void;
}

const AUX_BUTTON =
  "flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]";

// One aux button and the gap after it.
const AUX_SLOT = 22;

/** A Status row: the pick is the row itself, a muted "asks" and the status's
 *  keys at its end, and on hover its buttons at the right edge — keys to set
 *  it by on every row, edit and remove on the user's own. The buttons overlay
 *  the edge rather than reserving it, so every row's end lines up at rest and
 *  only the hovered row slides its words clear. The room they need is reserved
 *  instead in the gap between the name and the words, sized for the most
 *  buttons a row has, so the widest row already sizes the panel for its
 *  hovered state and nothing resizes. The menu's arrow keys skip the buttons,
 *  so a row stays one stop. A row listening for keys keeps them showing. */
export function WorkStatusMenuRow({
  label,
  emoji,
  current,
  asks,
  onPick,
  actions,
  shortcut,
  recording,
  onRecord,
}: WorkStatusMenuRowProps) {
  const listening = recording !== undefined;
  const aux = { "--aux": `${(actions ? 3 : 1) * AUX_SLOT}px` } as CSSProperties;
  return (
    <div
      style={aux}
      data-shortcut-recording={listening ? "" : undefined}
      className="group relative flex items-center text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-within:bg-[var(--bg-hover)] focus-within:text-[var(--text-primary)]"
    >
      <button
        type="button"
        onClick={onPick}
        className={`flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-3 text-left outline-none ${
          listening
            ? "pr-[calc(12px+var(--aux))]"
            : "pr-3 group-hover:pr-[calc(12px+var(--aux))] group-focus-within:pr-[calc(12px+var(--aux))]"
        }`}
      >
        <span className="flex shrink-0 items-center">
          <WorkStatusEmoji emoji={emoji} />
        </span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span
          aria-hidden="true"
          className={`shrink-0 ${
            listening
              ? "w-[calc(66px-var(--aux))]"
              : "w-[66px] group-hover:w-[calc(66px-var(--aux))] group-focus-within:w-[calc(66px-var(--aux))]"
          }`}
        />
        {listening ? (
          <span className="shrink-0 text-[10px] text-[var(--accent-cyan)]">{recording}</span>
        ) : (
          <>
            {asks && <span className="shrink-0 text-[10px] text-[var(--text-muted)]">asks</span>}
            {shortcut && (
              <span className="shrink-0 text-[10px] tracking-wide text-[var(--text-muted)]">{shortcut}</span>
            )}
          </>
        )}
        {current && (
          <span className="flex shrink-0 items-center text-[var(--text-muted)]">
            <CheckIcon />
          </span>
        )}
      </button>
      <span
        className={`absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5 transition-opacity ${
          listening
            ? "opacity-100"
            : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          data-menu-aux=""
          aria-label={listening ? "Stop listening for keys" : `Set keys for ${label}`}
          title={listening ? "Esc to stop" : "Set keys"}
          onClick={onRecord}
          className={`${AUX_BUTTON} ${listening ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : ""}`}
        >
          <Keyboard size={12} />
        </button>
        {actions && (
          <>
            <button
              type="button"
              tabIndex={-1}
              data-menu-aux=""
              aria-label={`Edit ${label}`}
              onClick={actions.onEdit}
              className={AUX_BUTTON}
            >
              <PencilIcon size={12} />
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-menu-aux=""
              aria-label={`Remove ${label}`}
              onClick={actions.onRemove}
              className={AUX_BUTTON}
            >
              <XIcon />
            </button>
          </>
        )}
      </span>
    </div>
  );
}
