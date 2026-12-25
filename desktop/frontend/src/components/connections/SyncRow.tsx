import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { PeerSetAutoSync } from "../../../bridge/commands";
import type { PeerClient } from "../../peer/usePeerState";
import { autoSyncHint, canCompare, canSyncNow, lastSyncedText, syncPill, type SyncDiff } from "../../peer/usePeerSync";
import { Toggle } from "../ui/Toggle";

// Long enough to see that a comparison ran again, even one that fails at once.
const SHOWN_MS = 500;

// One host's config sync: how the two compare, and the one thing to do about
// it. A comparison that failed says why and can be tried again right here.
export function SyncRow({
  peer,
  diff,
  busy,
  onSync,
  onCompare,
}: {
  peer: PeerClient;
  diff: SyncDiff | undefined;
  busy: string | null;
  onSync: () => void;
  onCompare: () => Promise<unknown>;
}) {
  const [retrying, setRetrying] = useState(false);
  const name = peer.alias || peer.host;
  const checking = canCompare(peer) && (retrying || !!diff?.loading);
  const failed = canCompare(peer) && (retrying || !!diff?.error);
  const pill = syncPill(peer, diff && { ...diff, loading: checking });
  const hint = autoSyncHint(peer);

  const compareAgain = async () => {
    setRetrying(true);
    await Promise.all([onCompare(), new Promise((resolve) => setTimeout(resolve, SHOWN_MS))]);
    setRetrying(false);
  };

  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-[var(--text-primary)]">{name}</p>
            <span
              title={pill.title}
              className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                color: pill.color,
                backgroundColor: `color-mix(in srgb, ${pill.color} 14%, transparent)`,
              }}
            >
              {pill.text}
            </span>
          </div>
          <p className="truncate text-[11px] text-[var(--text-muted)]">{lastSyncedText(peer)}</p>
          {canCompare(peer) && diff?.error && (
            <p
              className={`select-text text-[11px] leading-relaxed text-[var(--accent-red-text)] transition-opacity [overflow-wrap:anywhere] ${
                checking ? "opacity-60" : ""
              }`}
            >
              {diff.error}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => (failed ? void compareAgain() : onSync())}
          disabled={failed ? checking : !canSyncNow(peer, diff, busy)}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)] disabled:cursor-default disabled:opacity-40"
        >
          <RefreshCw size={13} className={busy === peer.slug || (failed && checking) ? "animate-spin" : ""} />
          {!failed ? "Sync now" : checking ? "Checking…" : "Try again"}
        </button>
      </div>
      <div className="mt-3 flex items-start gap-3 border-t border-[var(--border)] pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-[var(--text-primary)]">Keep in sync automatically</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Changes on either side sync shortly after they happen. If both change the same item, the newer change wins
            and a backup is kept.
          </p>
          {hint && <p className="mt-1 text-[11px] text-[var(--text-muted)]">{hint}</p>}
        </div>
        <Toggle
          enabled={!!peer.autoSync}
          aria-label={`Keep config in sync with ${name} automatically`}
          onChange={(v) => void PeerSetAutoSync(peer.slug, v)}
        />
      </div>
    </div>
  );
}
