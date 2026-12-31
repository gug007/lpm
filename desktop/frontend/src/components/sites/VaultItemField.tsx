import { Vault, X } from "lucide-react";
import { FIELD_CLASS } from "../ui/fields";

// The 1Password item a login is read from, where its password would be.
export function VaultItemField({
  title,
  disabled,
  open,
  onOpen,
  onClear,
}: {
  title: string;
  disabled: boolean;
  open: boolean;
  /** Pick another item; left out when there's nothing to pick from. */
  onOpen?: () => void;
  onClear: () => void;
}) {
  return (
    <span className={`${FIELD_CLASS} flex items-center gap-1.5 py-1.5 pl-2.5 pr-1.5`}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`1Password, ${title}`}
        title={title}
        disabled={disabled || !onOpen}
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-normal outline-none"
      >
        <Vault size={13} className="shrink-0 text-[var(--text-muted)]" />
        <span className="min-w-0 truncate">{title}</span>
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">1Password</span>
      </button>
      <button
        type="button"
        aria-label="Type a password instead"
        title="Type a password instead"
        disabled={disabled}
        onClick={onClear}
        className="flex size-5 shrink-0 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
      >
        <X size={12} />
      </button>
    </span>
  );
}
