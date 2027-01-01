import { LoaderCircle, Plus } from "lucide-react";
import type { SettingsRowId } from "../../settings-registry";
import { BTN_SECONDARY } from "../ui/buttons";

// Every list in this pane ends the same way: one row that adds to it. Same
// shape whether it opens a form, mints an invite, or reaches for SSH, so the way
// to add a machine never has to be found twice.
export function AddRow({
  title,
  description,
  action,
  busy = false,
  expanded = false,
  working = false,
  settingsRow,
  onClick,
}: {
  title: string;
  description: string;
  /// What the button at the row's end says.
  action: string;
  busy?: boolean;
  expanded?: boolean;
  /// What it added is still going on, whether the row is open or folded.
  working?: boolean;
  /// Its search entry in Settings, which opens it (revealSettingsRow).
  settingsRow?: SettingsRowId;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-expanded={expanded}
      data-settings-row={settingsRow}
      data-settings-opens={settingsRow && ""}
      className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-60"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-active)] text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]">
        {working && !expanded ? (
          <LoaderCircle size={16} className="animate-spin text-[var(--accent-cyan)]" />
        ) : (
          <Plus size={16} className={`transition-transform ${expanded && !working ? "rotate-45" : ""}`} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{title}</p>
        <p className="text-[11px] tabular-nums text-[var(--text-muted)]">{description}</p>
      </div>
      <span aria-hidden className={`${BTN_SECONDARY} shrink-0 group-hover:bg-[var(--bg-active)]`}>
        {expanded ? (working ? "Hide" : "Cancel") : action}
      </span>
    </button>
  );
}
