import { copyToClipboard } from "../../copyToClipboard";
import type { StatusGroup } from "../../conversation/statusScreen";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import { Modal } from "../ui/Modal";

export type StatusView =
  | { state: "reading" }
  | { state: "read"; groups: StatusGroup[] }
  | { state: "failed"; error: string };

interface ConversationStatusProps {
  view: StatusView;
  onAgain: () => void;
  onClose: () => void;
}

const asText = (groups: StatusGroup[]) =>
  groups
    .map((group) =>
      [group.title, ...group.rows.map((row) => (row.label ? `${row.label}: ${row.value}` : row.value))]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");

// /status typed in the chat: what Claude Code's own panel says, read off the
// terminal under the chat and shown here.
export function ConversationStatus({ view, onAgain, onClose }: ConversationStatusProps) {
  const groups = view.state === "read" ? view.groups : null;
  return (
    <Modal
      open
      onClose={onClose}
      zIndexClassName="z-[60]"
      contentClassName="flex max-h-[min(80vh,40rem)] w-[36rem] max-w-[92vw] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-xl"
    >
      <h3 className="px-5 pt-5 text-base font-semibold text-[var(--text-primary)]">Claude Code status</h3>
      <div aria-live="polite" className="min-h-0 flex-1 select-text overflow-y-auto px-5 pb-2 pt-3 text-[12px]">
        {view.state === "reading" && <p className="py-4 text-[var(--text-muted)]">Asking Claude…</p>}
        {view.state === "failed" && <p className="py-4 text-[var(--text-secondary)]">{view.error}</p>}
        {groups?.map((group, g) => (
          <section key={g} className="border-b border-[var(--border)] py-2.5 last:border-b-0">
            {group.title && <h4 className="mb-1.5 font-semibold text-[var(--text-secondary)]">{group.title}</h4>}
            <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-1">
              {group.rows.map((row, r) =>
                row.label ? (
                  <div key={r} className="contents">
                    <dt className="text-[var(--text-muted)]">{row.label}</dt>
                    <dd className="min-w-0 break-words text-[var(--text-primary)]">{row.value}</dd>
                  </div>
                ) : (
                  <dd key={r} className="col-span-2 break-words text-[var(--text-primary)]">
                    {row.value}
                  </dd>
                ),
              )}
            </dl>
          </section>
        ))}
      </div>
      <div className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        {groups && (
          <button type="button" className={BTN_SECONDARY} onClick={() => void copyToClipboard(asText(groups))}>
            Copy
          </button>
        )}
        <button type="button" className={BTN_SECONDARY} disabled={view.state === "reading"} onClick={onAgain}>
          Refresh
        </button>
        <button type="button" autoFocus onClick={onClose} className={BTN_PRIMARY}>
          Done
        </button>
      </div>
    </Modal>
  );
}
