import { useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { isImeComposing } from "../../imeComposing";
import { FIELD_CLASS } from "../ui/fields";

// A password being typed, with a button to check it.
export function PasswordInput({
  value,
  onChange,
  placeholder,
  disabled,
  autoFocus = false,
  label,
  onEnter,
  extra,
  onFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled: boolean;
  autoFocus?: boolean;
  /** What to call it when no label sits around it. */
  label?: string;
  onEnter?: () => void;
  /** A button of its own, left of the one that shows the password. */
  extra?: ReactNode;
  onFocus?: () => void;
}) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input
        type={shown ? "text" : "password"}
        aria-label={label}
        autoFocus={autoFocus}
        className={`${FIELD_CLASS} py-1.5 pl-2.5 ${extra ? "pr-15" : "pr-8"}`}
        onFocus={onFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (!onEnter || e.key !== "Enter" || isImeComposing(e)) return;
          e.preventDefault();
          e.stopPropagation();
          onEnter();
        }}
        placeholder={placeholder}
        autoComplete="new-password"
        spellCheck={false}
        disabled={disabled}
      />
      {extra}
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
  );
}
