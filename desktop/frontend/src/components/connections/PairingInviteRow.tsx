import { Clock } from "lucide-react";
import { useNow } from "../../hooks/useNow";
import type { PeerHostPairing } from "../../peer/usePeerState";
import { encodeInvite } from "../../peer/invite";
import { runsOutIn } from "../../peer/inviteTime";
import { InviteChip } from "./InviteChip";
import { MACHINE as M } from "../../machineWords";

// An invite this machine made, waiting to be pasted on the other one. It stays
// in the list until it's used, cancelled or out of time: closing the pane never
// cancels it.
export function PairingInviteRow({
  pairing,
  cancelTurnsOff,
  cancelling,
  onCancel,
}: {
  pairing: PeerHostPairing;
  // Allow control is only on for this invite, so it goes off with it.
  cancelTurnsOff: boolean;
  cancelling: boolean;
  onCancel: () => void;
}) {
  const now = useNow(!!pairing.expiresAt);
  const invite = encodeInvite({ hosts: pairing.hosts, port: pairing.port, code: pairing.code, fp: pairing.fp });

  return (
    <div
      className="px-4 py-4"
      style={{ backgroundColor: "color-mix(in srgb, var(--accent-green) 5%, transparent)" }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-[var(--text-primary)]">Waiting for {M.anotherMachine} to join</p>
        {!!pairing.expiresAt && (
          <p className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
            <Clock size={12} aria-hidden />
            {runsOutIn(pairing.expiresAt, now)}
          </p>
        )}
      </div>
      <p className="mb-3 mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Copy this invite and paste it on {M.otherMachine}. It works once.{" "}
        {cancelTurnsOff
          ? "Creating it turned on Allow control, and cancelling turns it off again."
          : "Allow control stays on if you cancel it."}
      </p>
      <InviteChip invite={invite} />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[11px] text-[var(--text-muted)]">
          Or enter manually:{" "}
          <span className="font-mono tracking-widest text-[var(--text-secondary)]">{pairing.code}</span> ·{" "}
          {pairing.hosts[0]}:{pairing.port}
        </p>
        <button
          onClick={onCancel}
          disabled={cancelling}
          aria-label="Cancel the invite"
          className="shrink-0 rounded-md px-2.5 py-1 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red)] disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
