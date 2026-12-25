import { XIcon } from "../../icons";

interface ConnectModalHeaderProps {
  title: string | undefined;
  note: string;
  onClose: () => void;
  // The room under it.
  className: string;
}

/** The top of a window that links a service without leaving the automation. */
export function ConnectModalHeader({ title, note, onClose, className }: ConnectModalHeaderProps) {
  return (
    <header className={`flex items-start justify-between gap-4 px-6 pt-5 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">{title}</h2>
        <p className="mt-1.5 text-[12.5px] leading-5 text-[var(--text-muted)]">{note}</p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="-mr-2 -mt-1 rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <XIcon />
      </button>
    </header>
  );
}
