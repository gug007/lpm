import { CheckIcon } from "../../icons";
import { SearchHighlight } from "../../SearchHighlight";

// One option in a row picker's menu, with a check on the selection. `detail`
// sits at its right, `hint` says under it what picking it means, and `query`
// marks what was typed to find it. A `dim` one can be picked, but won't work yet.
export function RowMenuItem({
  label,
  active,
  onClick,
  detail,
  hint,
  query,
  dim = false,
  disabled = false,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  detail?: string;
  hint?: string;
  query?: string;
  dim?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      data-active={active || undefined}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors focus-visible:outline-none ${
        hint ? "items-start" : "items-center"
      } ${
        disabled
          ? "text-[var(--text-muted)]"
          : `hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)] ${
              active
                ? "text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:text-[var(--text-primary)]"
            }`
      } ${dim ? "opacity-45" : ""}`}
    >
      <span
        className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[var(--accent-cyan)] [&_svg]:h-3.5 [&_svg]:w-3.5 ${
          hint ? "mt-[3px]" : ""
        }`}
      >
        {active && <CheckIcon />}
      </span>
      <span className={hint ? "min-w-0 flex-1" : "min-w-0 truncate"}>
        {query ? <SearchHighlight text={label} query={query} /> : label}
        {hint && (
          <span className="mt-0.5 block text-[12px] leading-snug text-[var(--text-muted)]">{hint}</span>
        )}
      </span>
      {detail && (
        <span className="ml-auto shrink-0 pl-2 text-[12px] text-[var(--text-muted)]">{detail}</span>
      )}
    </button>
  );
}
