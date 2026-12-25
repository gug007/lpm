import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { FIELD_CLASS } from "../ui/fields";

// A login's password, with a button to check what was typed.
export function PasswordField({
  value,
  onChange,
  placeholder,
  disabled,
  autoFocus = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled: boolean;
  autoFocus?: boolean;
}) {
  const [shown, setShown] = useState(false);
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
      Password
      <span className="relative block">
        <input
          type={shown ? "text" : "password"}
          autoFocus={autoFocus}
          className={`${FIELD_CLASS} py-1.5 pl-2.5 pr-8`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete="new-password"
          spellCheck={false}
          disabled={disabled}
        />
        <button
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          disabled={disabled}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-md text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          {shown ? <EyeOff size={13} /> : <Eye size={13} />}
        </button>
      </span>
    </label>
  );
}
