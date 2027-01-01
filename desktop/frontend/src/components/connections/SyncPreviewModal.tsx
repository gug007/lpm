import { useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { Modal } from "../ui/Modal";
import { PeerSetAutoSync, PeerSyncRun } from "../../../bridge/commands";
import { useNow } from "../../hooks/useNow";
import { MACHINE as M } from "../../machineWords";
import { syncButtonText } from "../../peer/syncButtonText";
import { syncItemKey, type SyncItem } from "../../peer/syncItems";
import { SyncItemRow } from "./SyncItemRow";

export interface SyncRunResult {
  applied: number;
  pushed: number;
  errors: string[];
  conflicts?: SyncItem[];
  backupPath?: string;
}

const KIND_ORDER: { kind: SyncItem["kind"]; label: string }[] = [
  { kind: "project", label: "Projects" },
  { kind: "global", label: "Global" },
  { kind: "template", label: "Templates" },
  { kind: "skill", label: "Skills" },
  { kind: "kept-skill", label: "Skills kept out of Git" },
  { kind: "shared-skill", label: "Shared skills" },
];

export function SyncPreviewModal({
  open,
  peerName,
  slug,
  items,
  keeps = false,
  inStep = false,
  onClose,
  onSynced,
}: {
  open: boolean;
  peerName: string;
  slug: string;
  items: SyncItem[];
  // This sync turns on keeping the two in step.
  keeps?: boolean;
  // They already sync by themselves, so whatever was left out would follow soon.
  inStep?: boolean;
  onClose: (synced: boolean) => void;
  onSynced?: () => void;
}) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SyncRunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set());
  useNow(open && !result, 30_000);

  const picks = !keeps && !inStep;
  const ticked = (item: SyncItem) => !picks || !leftOut.has(syncItemKey(item));
  const chosen = items.filter(ticked);
  const tick = (item: SyncItem, on: boolean) => {
    if (running) return;
    setLeftOut((prev) => {
      const next = new Set(prev);
      if (on) next.delete(syncItemKey(item));
      else next.add(syncItemKey(item));
      return next;
    });
  };

  const close = () => {
    if (running) return;
    setResult(null);
    setError(null);
    setLeftOut(new Set());
    onClose(result !== null);
  };

  // Nothing to copy now, only whether to keep it that way.
  const matches = keeps && items.length === 0;

  const confirm = async () => {
    setRunning(true);
    setError(null);
    try {
      if (matches) {
        await PeerSetAutoSync(slug, true);
        onClose(true);
        return;
      }
      const r = (await PeerSyncRun(slug, items.filter((item) => !ticked(item)))) as SyncRunResult;
      if (keeps) await PeerSetAutoSync(slug, true);
      setResult(r);
      onSynced?.();
    } catch (err) {
      setError(String(err));
    } finally {
      setRunning(false);
    }
  };

  const grouped = KIND_ORDER.map((g) => ({
    ...g,
    rows: items.filter((i) => i.kind === g.kind),
  })).filter((g) => g.rows.length > 0);

  return (
    <Modal
      open={open}
      onClose={close}
      backdrop
      zIndexClassName="z-[60]"
      contentClassName="flex max-h-[85vh] w-[min(560px,92vw)] flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="flex shrink-0 items-start gap-3 px-6 pb-1 pt-6">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]">
          <RefreshCw size={18} />
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold leading-tight text-[var(--text-primary)]">
            {keeps ? "Keep the same config as" : "Sync config with"}{" "}
            <span className="font-mono text-[var(--text-secondary)]">{peerName}</span>
          </h3>
          <p className="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
            {matches
              ? `The two ${M.plural} already match, so nothing changes now.`
              : `The newer copy of each item wins, and when an item changed on both ${M.plural} the newer change is kept. A full backup of each ${M.noun}'s config is taken first.`}
            {keeps &&
              ` After this, changes on either ${M.noun} sync by themselves; turn that off in Settings → Connections.`}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="-mr-1 -mt-1 ml-auto shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <X size={16} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4 pt-5">
        {result ? (
          <div className="space-y-3">
            <div className="flex items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-4 py-3">
              <div className="flex-1">
                <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                  {result.applied}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">applied to {M.thisMachine}</p>
              </div>
              <div className="flex-1">
                <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                  {result.pushed}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">pushed to {peerName}</p>
              </div>
            </div>
            {result.errors.length > 0 && (
              <div className="rounded-xl border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/5 px-4 py-3">
                <p className="mb-1 text-[12px] font-medium text-[var(--accent-red)]">
                  {result.errors.length} item{result.errors.length === 1 ? "" : "s"} failed
                </p>
                <ul className="space-y-0.5 text-[11px] text-[var(--text-muted)]">
                  {result.errors.map((e, i) => (
                    <li key={i} className="truncate">
                      {e}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.applied > 0 && result.backupPath && (
              <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                A backup of {M.thisMachine}&#39;s previous config was saved to{" "}
                <span className="break-all font-mono text-[var(--text-secondary)]">
                  {result.backupPath}
                </span>
              </p>
            )}
          </div>
        ) : (
          grouped.map((g) => (
            <div key={g.kind}>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                {g.label}
              </p>
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
                {g.rows.map((it) => (
                  <SyncItemRow
                    key={syncItemKey(it)}
                    item={it}
                    peerName={peerName}
                    ticked={ticked(it)}
                    onTick={picks ? (on) => tick(it, on) : undefined}
                  />
                ))}
              </div>
            </div>
          ))
        )}
        {error && <p className="text-[12px] text-[var(--accent-red)]">{error}</p>}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border)] px-6 py-4">
        <button
          type="button"
          onClick={close}
          disabled={running}
          className="rounded-lg px-4 py-2 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
        >
          {result ? "Done" : keeps ? "Not now" : "Cancel"}
        </button>
        {!result && (
          <button
            type="button"
            onClick={confirm}
            disabled={running || (chosen.length === 0 && !matches)}
            className="rounded-lg bg-[var(--text-primary)] px-4 py-2 text-[13px] font-medium text-[var(--bg-primary)] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {running
              ? "Syncing…"
              : matches
                ? "Keep in sync"
                : syncButtonText(chosen)}
          </button>
        )}
      </div>
    </Modal>
  );
}
