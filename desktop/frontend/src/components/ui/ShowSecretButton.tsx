import { Eye, EyeOff } from "lucide-react";

/** At the end of a hidden field: shows what's typed in it, or hides it again. */
export function ShowSecretButton({
  name,
  shown,
  disabled = false,
  onToggle,
}: {
  /** What's hidden, as in "Show password". */
  name: string;
  shown: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${shown ? "Hide" : "Show"} ${name}`}
      title={shown ? "Hide" : "Show"}
      disabled={disabled}
      onClick={onToggle}
      className="absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-md text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-40"
    >
      {shown ? <EyeOff size={13} /> : <Eye size={13} />}
    </button>
  );
}
