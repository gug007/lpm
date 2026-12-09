import type { ReactNode } from "react";
import type { SignInChoice } from "../signInChoices";
import { SegmentedControl } from "./ui/SegmentedControl";

// One setting of a saved login as a row of segments, what the picked one means
// under it, and what it needs filled in.
export function SignInSegmented<T extends string>({
  legend,
  value,
  choices,
  onChange,
  disabled,
  detail,
  hideLegend = false,
}: {
  legend: string;
  value: T;
  choices: SignInChoice<T>[];
  onChange: (value: T) => void;
  disabled: boolean;
  detail?: ReactNode;
  /** For a row that already names the setting. */
  hideLegend?: boolean;
}) {
  const picked = choices.find((c) => c.value === value);
  return (
    <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-1.5">
      <legend
        className={
          hideLegend
            ? "sr-only"
            : "mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]"
        }
      >
        {legend}
      </legend>
      <SegmentedControl
        ariaLabel={legend}
        value={value}
        onChange={onChange}
        fullWidth
        options={choices.map((c) => ({
          value: c.value,
          label: c.badge ? (
            <span className="inline-flex items-center gap-1">
              {c.short}
              <span className="rounded bg-[var(--accent-amber)]/15 px-1 text-[9.5px] leading-[14px] text-[var(--accent-amber)]">
                {c.badge}
              </span>
            </span>
          ) : (
            c.short
          ),
        }))}
      />
      {detail}
      {picked?.hint && (
        <p className="text-[11.5px] leading-snug text-[var(--text-muted)]">
          {picked.hint}
        </p>
      )}
    </fieldset>
  );
}
