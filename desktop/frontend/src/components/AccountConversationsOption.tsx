interface AccountConversationsOptionProps {
  label: string;
  detail: string;
  picked: boolean;
  onPick: () => void;
}

/** One way to deal with the conversations of an account that is being removed. */
export function AccountConversationsOption({ label, detail, picked, onPick }: AccountConversationsOptionProps) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-2.5 px-3 py-2.5 transition-colors hover:bg-[var(--bg-hover)] ${
        picked ? "bg-[var(--bg-secondary)]" : ""
      }`}
    >
      <input
        type="radio"
        name="account-conversations"
        checked={picked}
        onChange={onPick}
        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent-blue)]"
      />
      <span className="min-w-0 text-[13px] text-[var(--text-primary)]">
        {label}
        <span className="mt-px block text-[11px] text-[var(--text-muted)]">{detail}</span>
      </span>
    </label>
  );
}
