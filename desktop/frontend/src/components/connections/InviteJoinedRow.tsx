import { Check } from "lucide-react";
import type { PeerHostDevice } from "../../peer/usePeerState";
import { MACHINE as M } from "../../machineWords";

// Who used the invite made in this dialog, with the way to take it back: anyone
// the invite reached could have been first.
export function InviteJoinedRow({ device, onRemove }: { device: PeerHostDevice; onRemove: () => void }) {
  const name = device.name || M.AnotherMachine;
  return (
    <div
      role="status"
      className="flex items-center gap-3 px-4 py-3"
      style={{ backgroundColor: "color-mix(in srgb, var(--accent-green) 5%, transparent)" }}
    >
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--accent-green-text)]"
        style={{ backgroundColor: "color-mix(in srgb, var(--accent-green) 15%, transparent)" }}
      >
        <Check size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{name} joined</p>
        <p className="text-[11px] text-[var(--text-muted)]">It can open {M.thisMachine}'s projects now.</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove access for ${name}…`}
        className="shrink-0 rounded-md px-2.5 py-1 text-xs text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red)] focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
      >
        Remove access…
      </button>
    </div>
  );
}
