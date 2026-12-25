import { Check, TriangleAlert } from "lucide-react";
import { backedUpWhen } from "../../keyBackup";
import { MACHINE } from "../../machineWords";

const NOTE = "flex items-start gap-2 px-4 py-2.5 text-[12px] leading-relaxed";

// Over the notes key's rows: when it was last backed up, or what's at stake while
// it isn't. `undefined` until that's known.
export function KeyBackupNote({ backedUpAt }: { backedUpAt: number | null | undefined }) {
  if (backedUpAt) {
    return (
      <p className={`${NOTE} text-[var(--text-secondary)]`}>
        <Check size={14} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent-green-text)]" />
        <span>
          Key backed up {backedUpWhen(backedUpAt, Date.now())}. Keep the file and its password somewhere safe.
        </span>
      </p>
    );
  }
  return (
    <p
      className={`${NOTE} bg-[var(--accent-amber)]/10 text-[var(--accent-amber-text)] ${backedUpAt === undefined ? "invisible" : ""}`}
    >
      <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
      <span>
        Notes are encrypted with this key. Without a backup, they can't be restored on {MACHINE.anotherMachine}.
      </span>
    </p>
  );
}
