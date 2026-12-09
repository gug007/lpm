import type { ReactNode } from "react";

export interface SignInChoice<T extends string> {
  value: T;
  label: string;
  hint?: ReactNode;
  badge?: string;
}

// One choice from a short list on the save-login card, each with a line on
// what it means.
export function SignInChoiceList<T extends string>({
  name,
  legend,
  value,
  choices,
  onChange,
  disabled,
}: {
  name: string;
  legend: string;
  value: T;
  choices: SignInChoice<T>[];
  onChange: (value: T) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-1" disabled={disabled}>
      <legend className="mb-1 text-[11px] font-medium text-[var(--text-secondary)]">{legend}</legend>
      {choices.map((choice) => (
        <label
          key={choice.value}
          className="flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-[var(--bg-hover)]"
        >
          <input
            type="radio"
            name={name}
            checked={value === choice.value}
            onChange={() => onChange(choice.value)}
            className="mt-[3px] h-3 w-3 accent-[var(--accent-blue)]"
          />
          <span className="min-w-0">
            <span className="text-[12px] text-[var(--text-primary)]">{choice.label}</span>
            {choice.badge && (
              <span className="ml-1.5 rounded bg-[var(--bg-active)] px-1 py-px text-[10px] text-[var(--text-secondary)]">
                {choice.badge}
              </span>
            )}
            {choice.hint && <span className="block text-[11px] leading-snug text-[var(--text-muted)]">{choice.hint}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
