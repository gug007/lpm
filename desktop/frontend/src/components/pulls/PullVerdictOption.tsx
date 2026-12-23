import type { PULL_VERDICTS } from "../../pullReview";

interface PullVerdictOptionProps {
  name: string;
  option: (typeof PULL_VERDICTS)[number];
  picked: boolean;
  onPick: () => void;
}

export function PullVerdictOption({ name, option, picked, onPick }: PullVerdictOptionProps) {
  return (
    <label className="-mx-1.5 flex cursor-pointer items-start gap-2.5 rounded-md px-1.5 py-1.5 transition-colors hover:bg-[var(--bg-hover)]">
      <input
        type="radio"
        name={name}
        checked={picked}
        onChange={onPick}
        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--text-primary)]"
      />
      <span className="flex min-w-0 flex-col">
        <span className="text-[12.5px] font-medium leading-tight text-[var(--text-primary)]">{option.label}</span>
        <span className="text-[11.5px] leading-snug text-[var(--text-muted)]">{option.detail}</span>
      </span>
    </label>
  );
}
