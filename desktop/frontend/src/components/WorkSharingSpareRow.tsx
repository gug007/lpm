import { midSentence } from "../workSharing";
import { Toggle } from "./ui/Toggle";

// Let the other computers go first while this one is on battery, in every project.
export function WorkSharingSpareRow({
  name,
  on,
  onChange,
}: {
  name: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const title = `Spare ${midSentence(name)} on battery`;
  return (
    <div className="flex items-center gap-2.5 px-3.5 py-[7px]">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium leading-[18px] text-[var(--text-primary)]">{title}</div>
        <div className="text-[11px] leading-[15px] text-[var(--text-muted)]">
          In every project, others go first until it's plugged in
        </div>
      </div>
      <Toggle enabled={on} aria-label={title} onChange={onChange} />
    </div>
  );
}
