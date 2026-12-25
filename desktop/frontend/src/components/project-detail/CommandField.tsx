import { useLayoutEffect, useRef, type Ref } from "react";

// Commands routinely outgrow one line (long CLI invocations with flags), so
// the field is an auto-growing textarea rather than a truncating input. Enter
// still submits; Shift+Enter inserts a newline when `multiline` allows it.
export function CommandField({
  inputRef,
  label,
  hint,
  value,
  onChange,
  onEnter,
  placeholder,
  multiline = false,
  error,
}: {
  inputRef?: Ref<HTMLTextAreaElement>;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  placeholder: string;
  multiline?: boolean;
  error?: string | null;
}) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);

  const setRefs = (el: HTMLTextAreaElement | null) => {
    innerRef.current = el;
    if (typeof inputRef === "function") inputRef(el);
    else if (inputRef) inputRef.current = el;
  };

  return (
    <label className="block">
      <span className="mb-2 flex items-center justify-between gap-3 text-[12px] font-medium text-[var(--text-secondary)]">
        <span>{label}</span>
        {hint && (
          <span className="text-[12px] font-normal text-[var(--text-muted)]">
            {hint}
          </span>
        )}
      </span>
      <textarea
        ref={setRefs}
        value={value}
        rows={1}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          if (multiline && e.shiftKey) return;
          e.preventDefault();
          if (onEnter && !e.shiftKey) {
            e.stopPropagation();
            onEnter();
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        className={`block max-h-40 w-full resize-none overflow-y-auto rounded-lg border bg-[var(--bg-secondary)] px-4 py-3 font-mono text-[13px] leading-5 text-[var(--text-primary)] outline-none transition placeholder:font-sans placeholder:text-[var(--text-muted)] ${
          error
            ? "border-[var(--accent-red)]"
            : "border-transparent focus:border-[var(--accent-cyan)] focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent-cyan)_15%,transparent)]"
        }`}
      />
      {error && (
        <span role="alert" className="mt-1.5 block text-[12px] text-[var(--accent-red)]">
          {error}
        </span>
      )}
    </label>
  );
}
