import type { PeerStatus } from "../peer/peerStatus";
import { fullReason } from "../peer/sidebarStatus";
import { ROLLUP_SEPARATOR_CLASS } from "./sidebarRollup";

// A computer's state in its section header: the few words that fit, with the
// whole reason on hover and for screen readers. `note` follows it, and a dot
// leads into the button beside it.
export function SidebarPeerState({
  status,
  note,
  beforeAction,
}: {
  status: PeerStatus;
  note?: string;
  beforeAction: boolean;
}) {
  const full = fullReason(status);
  return (
    <span title={full}>
      <span className={status.tone === "error" ? "text-[var(--accent-red-text)]" : undefined}>
        <span aria-hidden>{status.short}</span>
        <span className="sr-only">{full}</span>
      </span>
      {note && (
        <>
          <span className={ROLLUP_SEPARATOR_CLASS}>·</span>
          {note}
        </>
      )}
      {beforeAction && (
        <span aria-hidden className={ROLLUP_SEPARATOR_CLASS}>
          ·
        </span>
      )}
    </span>
  );
}
