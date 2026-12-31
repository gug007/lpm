import type { DiskGroup } from "../../diskGroups";
import { listNames } from "../ignored/syncWords";
import { CheckboxInput } from "../settings/CheckboxInput";

/** Whether what someone ticked for this cleanup also goes automatically from now on. */
export function DiskFromNowOn({
  kinds,
  value,
  onChange,
}: {
  kinds: readonly DiskGroup[];
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const isOne = kinds.length === 1 && kinds[0]!.id === "docker";
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border)] px-3 py-2.5">
      <span className="mt-0.5 flex">
        <CheckboxInput checked={value} onChange={onChange} />
      </span>
      <span className="min-w-0">
        <span className="block text-[var(--text-primary)]">
          Clean {listNames(kinds.map((g) => g.word))} automatically from now on, too
        </span>
        <span className="block text-[12px] text-[var(--text-muted)]">
          {isOne ? "Otherwise it goes only this time." : "Otherwise they go only this time."}
        </span>
      </span>
    </label>
  );
}
