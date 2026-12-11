import { RotateCcw, X } from "lucide-react";
import type { ReactNode } from "react";
import { BTN_SECONDARY_SM } from "./ui/buttons";
import { Modal } from "./ui/Modal";
import { SegmentedControl } from "./ui/SegmentedControl";

const WIDTH = 720;
export const DIALOG_GAP = 16;

interface RowLayoutDialogShellProps<P extends string> {
  title: string;
  intro: ReactNode;
  // Beside the close button: the Row builder's video guide.
  aside?: ReactNode;
  // The window's left edge, kept on screen.
  left: number;
  onClose: () => void;
  presets: { value: P; label: string }[];
  // The preset the layout matches, or null for one of the user's own.
  preset: P | null;
  onPreset: (id: P) => void;
  canReset: boolean;
  onReset: () => void;
  options: ReactNode;
  note: string;
  // The builder itself.
  children: ReactNode;
}

/** The window around a layout builder: its title, the presets to start from
 *  and a reset, then the builder, its options and a note. */
export function RowLayoutDialogShell<P extends string>({
  title,
  intro,
  aside,
  left,
  onClose,
  presets,
  preset,
  onPreset,
  canReset,
  onReset,
  options,
  note,
  children,
}: RowLayoutDialogShellProps<P>) {
  return (
    <Modal open onClose={onClose} backdrop={false}>
      <div
        className="fixed top-14 flex max-h-[calc(100vh-72px)] flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
        style={{ left: Math.max(DIALOG_GAP, Math.min(left, window.innerWidth - WIDTH - DIALOG_GAP)), width: WIDTH }}
      >
        <header className="flex items-start gap-3 border-b border-[var(--border)] px-5 pb-3.5 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">{title}</h2>
            <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">{intro}</p>
          </div>
          <div className="-mr-1.5 flex shrink-0 items-center gap-3">
            {aside}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] outline-none hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]"
            >
              <X size={15} />
            </button>
          </div>
        </header>
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-5 py-2.5">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Start from</span>
          <SegmentedControl ariaLabel="Start from" value={preset ?? ("" as P)} options={presets} onChange={onPreset} />
          {!preset && <span className="text-[11.5px] text-[var(--text-muted)]">Your own layout</span>}
          <button
            type="button"
            onClick={onReset}
            disabled={!canReset}
            className={`${BTN_SECONDARY_SM} ml-auto inline-flex items-center gap-1.5 disabled:opacity-50`}
          >
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-5 py-4">
          {children}
          <section className="flex flex-col gap-2">
            <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Options</h3>
            {options}
          </section>
          <p className="text-[11.5px] leading-relaxed text-[var(--text-muted)]">{note}</p>
        </div>
      </div>
    </Modal>
  );
}
